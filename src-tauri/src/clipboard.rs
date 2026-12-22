//! Vigila el portapapeles y solo deja pasar lo que puede ser un objeto del juego.
//! El texto copiado puede ser privado: aquí nunca llega a un registro, a un error ni al disco.

use std::io::Read;
use std::os::unix::process::CommandExt;
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex, MutexGuard};

use serde::Serialize;
use tauri::ipc::Channel;

const MAX_TEXT: usize = 16 * 1024;
/// Texto, salto de línea y remate. Lo que no quepa se corta y se queda sin remate.
const MAX_FRAME: usize = MAX_TEXT + 64;

/// Lo que ejecuta `wl-paste` en cada cambio: el texto y un remate con el estado y el código de `cat`.
/// `timeout` evita que un programa colgado bloquee la vigilancia o deje un proceso huérfano.
const EMIT: &str = r#"timeout --foreground 2 cat; printf '\n%s %s\0' "$CLIPBOARD_STATE" "$?""#;

#[derive(Clone, Serialize)]
#[serde(tag = "kind", rename_all = "kebab-case")]
pub enum ClipboardEvent {
    Text { text: String },
    Down { reason: DownReason },
}

#[derive(Clone, Copy, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum DownReason {
    NotInstalled,
    Stopped,
}

/// Una sola vigilancia a la vez. La última en pedirse es la dueña y las anteriores callan.
#[derive(Clone, Default)]
pub struct Clipboard(Arc<Mutex<Current>>);

#[derive(Default)]
struct Current {
    turn: u64,
    child: Option<Child>,
}

impl Clipboard {
    /// Se puede llamar las veces que haga falta: sustituye a la vigilancia anterior.
    pub fn watch(&self, on_event: Channel<ClipboardEvent>) {
        let turn = self.next_turn();
        let this = self.clone();
        // PR_SET_PDEATHSIG sigue al hilo que lanza el proceso, así que este hilo vive tanto como él.
        std::thread::spawn(move || this.run(turn, &on_event));
    }

    pub fn stop(&self) {
        self.next_turn();
    }

    fn next_turn(&self) -> u64 {
        let mut current = self.lock();
        current.turn += 1;
        if let Some(child) = current.child.take() {
            kill_group(child);
        }
        current.turn
    }

    fn run(&self, turn: u64, on_event: &Channel<ClipboardEvent>) {
        let mut filter = Filter::new(text_now());
        let mut frames = Frames::default();

        let mut stdout = {
            let Some(mut current) = self.lock_if(turn) else {
                return;
            };
            match spawn_watcher() {
                Ok(mut child) => {
                    let stdout = child.stdout.take().expect("stdout se pidió como tubería");
                    current.child = Some(child);
                    stdout
                }
                Err(error) => {
                    let reason = match error.kind() {
                        std::io::ErrorKind::NotFound => DownReason::NotInstalled,
                        _ => DownReason::Stopped,
                    };
                    let _ = on_event.send(ClipboardEvent::Down { reason });
                    return;
                }
            }
        };

        let mut chunk = [0; 4096];
        while let Ok(n @ 1..) = stdout.read(&mut chunk) {
            for text in frames
                .push(&chunk[..n])
                .iter()
                .filter_map(|f| filter.accept(f))
            {
                let Some(_current) = self.lock_if(turn) else {
                    return;
                };
                let _ = on_event.send(ClipboardEvent::Text { text });
            }
        }

        let Some(mut current) = self.lock_if(turn) else {
            return;
        };
        if let Some(child) = current.child.take() {
            kill_group(child);
        }
        let _ = on_event.send(ClipboardEvent::Down {
            reason: DownReason::Stopped,
        });
    }

    fn lock(&self) -> MutexGuard<'_, Current> {
        self.0
            .lock()
            .expect("ningún hilo falla con el cerrojo puesto")
    }

    /// `None` si otra vigilancia ha tomado el relevo.
    fn lock_if(&self, turn: u64) -> Option<MutexGuard<'_, Current>> {
        Some(self.lock()).filter(|current| current.turn == turn)
    }
}

/// El texto que ya está copiado, o `None` si no hay o es de otro tipo.
fn text_now() -> Option<Vec<u8>> {
    let output = Command::new("timeout")
        .args(["2", "wl-paste", "--no-newline", "--type", "text"])
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .ok()?;
    output.status.success().then_some(output.stdout)
}

fn spawn_watcher() -> std::io::Result<Child> {
    let mut command = Command::new("wl-paste");
    command
        .args(["--type", "text", "--watch", "sh", "-c", EMIT])
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .process_group(0);
    let app = std::process::id();
    // SAFETY: entre fork y exec solo se hacen llamadas al sistema, sin memoria dinámica ni cerrojos.
    unsafe {
        command.pre_exec(move || {
            if libc::prctl(libc::PR_SET_PDEATHSIG, libc::SIGKILL) != 0 {
                return Err(std::io::Error::last_os_error());
            }
            // Si la app murió antes del prctl, la señal ya no llegará.
            if libc::getppid() as u32 != app {
                libc::_exit(1);
            }
            Ok(())
        });
    }
    command.spawn()
}

/// Mata `wl-paste` y lo que tenga en marcha, y recoge el proceso.
fn kill_group(mut child: Child) {
    // SAFETY: `child` aún no se ha recogido, así que su número sigue siendo suyo.
    unsafe { libc::kill(-(child.id() as i32), libc::SIGKILL) };
    let _ = child.wait();
}

/// Corta por NUL la salida de `wl-paste`, venga en los trozos que venga.
#[derive(Default)]
struct Frames(Vec<u8>);

impl Frames {
    fn push(&mut self, chunk: &[u8]) -> Vec<Vec<u8>> {
        let mut parts = chunk.split(|byte| *byte == 0).peekable();
        let mut complete = Vec::new();
        while let Some(part) = parts.next() {
            let room = MAX_FRAME - self.0.len();
            self.0.extend_from_slice(&part[..part.len().min(room)]);
            if parts.peek().is_some() {
                complete.push(std::mem::take(&mut self.0));
            }
        }
        complete
    }
}

/// Decide qué emisiones llegan a la ventana.
struct Filter {
    /// Lo copiado antes de empezar a vigilar. Solo cuenta para la primera emisión: `wl-paste` empieza
    /// repitiendo el texto que ya había, pero si había una imagen no emite nada.
    stale: Option<Vec<u8>>,
}

impl Filter {
    fn new(stale: Option<Vec<u8>>) -> Self {
        Self { stale }
    }

    fn accept(&mut self, frame: &[u8]) -> Option<String> {
        let stale = self.stale.take();
        // Sin este remate, la copia es sensible, está vacía o no llegó entera.
        let raw = frame.strip_suffix(b"\ndata 0")?;
        if raw.len() > MAX_TEXT || stale.as_deref() == Some(raw) {
            return None;
        }
        let text = String::from_utf8_lossy(raw);
        text.lines()
            .any(|line| line.trim() == "--------")
            .then(|| text.into_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ITEM: &str = "Item Class: Rings\r\nRarity: Unique\r\nVigilant View\r\nEmerald Ring\r\n--------\r\nItem Level: 80\r\n";

    fn data(text: &str) -> Vec<u8> {
        format!("{text}\ndata 0").into_bytes()
    }

    #[test]
    fn trocea_por_nul_aunque_lleguen_trozos_partidos() {
        let mut frames = Frames::default();
        assert!(frames.push(b"un").is_empty());
        assert_eq!(
            frames.push(b"o\0dos\0tr"),
            [b"uno".to_vec(), b"dos".to_vec()]
        );
        assert_eq!(frames.push(b"es\0"), [b"tres".to_vec()]);
        assert_eq!(frames.push(b"\0"), [b"".to_vec()]);
    }

    #[test]
    fn un_texto_enorme_no_llena_la_memoria_ni_estropea_el_siguiente() {
        let mut frames = Frames::default();
        for _ in 0..100 {
            assert!(frames.push(&[b'x'; 4096]).is_empty());
        }
        assert!(frames.0.len() <= MAX_FRAME);
        let mut end = b"\ndata 0\0".to_vec();
        end.extend(data(ITEM));
        end.push(0);
        let got = frames.push(&end);
        let mut filter = Filter::new(None);
        assert_eq!(filter.accept(&got[0]), None);
        assert_eq!(filter.accept(&got[1]).as_deref(), Some(ITEM));
    }

    #[test]
    fn solo_pasan_textos_enteros_con_separador() {
        let mut filter = Filter::new(None);
        assert_eq!(filter.accept(&data(ITEM)).as_deref(), Some(ITEM));
        assert_eq!(filter.accept(&data("una contraseña")), None);
        assert_eq!(filter.accept(&data("a -------- b")), None);
        for state in ["sensitive 0", "nil 0", "clear 0", "data 124"] {
            assert_eq!(
                filter.accept(format!("{ITEM}\n{state}").as_bytes()),
                None,
                "{state}"
            );
        }
    }

    #[test]
    fn limite_de_16_kb() {
        let sized = |size: usize| format!("{:x<size$}", "a\n--------\n");
        let mut filter = Filter::new(None);
        assert!(filter.accept(&data(&sized(MAX_TEXT))).is_some());
        assert_eq!(filter.accept(&data(&sized(MAX_TEXT + 1))), None);
    }

    #[test]
    fn el_texto_que_ya_estaba_se_descarta_una_sola_vez() {
        let mut filter = Filter::new(Some(ITEM.into()));
        assert_eq!(filter.accept(&data(ITEM)), None);
        assert!(filter.accept(&data(ITEM)).is_some());
    }

    #[test]
    fn si_al_arrancar_no_habia_texto_la_primera_copia_cuenta() {
        let mut image = Filter::new(None);
        assert!(image.accept(&data(ITEM)).is_some());
        let mut empty = Filter::new(None);
        assert_eq!(empty.accept(b"\nnil 0"), None);
        assert!(empty.accept(&data(ITEM)).is_some());
    }

    #[test]
    fn una_copia_hecha_justo_al_arrancar_no_se_pierde() {
        let mut filter = Filter::new(Some(b"lo de antes".into()));
        assert!(filter.accept(&data(ITEM)).is_some());
    }
}
