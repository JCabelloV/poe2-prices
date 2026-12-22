//! JSON en la carpeta de caché de la app, un archivo por clave.

use std::io::{self, Write};
use std::path::Path;

use serde_json::Value;
use tempfile::NamedTempFile;

/// Lo guardado, o `None` si no hay nada o no se puede leer.
pub fn read(dir: &Path, key: &str) -> Option<Value> {
    serde_json::from_slice(&std::fs::read(dir.join(file_name(key))).ok()?).ok()
}

/// Quien lea a la vez ve el archivo anterior o el nuevo, nunca uno a medias.
pub fn write(dir: &Path, key: &str, value: &Value) -> io::Result<()> {
    std::fs::create_dir_all(dir)?;
    let mut temp = NamedTempFile::new_in(dir)?;
    temp.write_all(value.to_string().as_bytes())?;
    temp.persist(dir.join(file_name(key)))?;
    Ok(())
}

/// Claves distintas dan nombres distintos, y ninguno contiene separadores ni puntos propios.
fn file_name(key: &str) -> String {
    let mut name = String::new();
    for byte in key.bytes() {
        match byte {
            b'a'..=b'z' | b'A'..=b'Z' | b'0'..=b'9' | b'-' | b'_' => name.push(byte.into()),
            _ => name += &format!("%{byte:02X}"),
        }
    }
    name + ".json"
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn guarda_y_lee_por_clave() {
        let dir = tempfile::tempdir().unwrap();
        let cache = dir.path().join("sin-crear");
        assert_eq!(read(&cache, "a"), None);
        write(&cache, "Liga X-Currency", &json!({ "at": 1 })).unwrap();
        write(&cache, "Liga X-Currency", &json!({ "at": 2 })).unwrap();
        write(&cache, "Liga_X-Currency", &json!({ "at": 3 })).unwrap();
        assert_eq!(read(&cache, "Liga X-Currency"), Some(json!({ "at": 2 })));
        std::fs::write(cache.join("rota.json"), "{").unwrap();
        assert_eq!(read(&cache, "rota"), None);
    }

    #[test]
    fn ninguna_clave_sale_de_la_carpeta() {
        let parent = tempfile::tempdir().unwrap();
        let cache = parent.path().join("cache");
        let keys = [
            "../fuera",
            "/etc/fuera",
            "..",
            ".",
            "",
            "a/b",
            "a\\b",
            "nulo\0",
            "eñe",
        ];
        for key in keys {
            write(&cache, key, &json!(key)).unwrap();
        }
        for key in keys {
            assert_eq!(read(&cache, key), Some(json!(key)), "{key:?}");
        }
        assert_eq!(std::fs::read_dir(&cache).unwrap().count(), keys.len());
        assert_eq!(std::fs::read_dir(parent.path()).unwrap().count(), 1);
    }

    #[test]
    fn escrituras_simultaneas_de_la_misma_clave() {
        let dir = tempfile::tempdir().unwrap();
        let long = |n: usize| json!(n.to_string().repeat(50_000));
        let path = dir.path();
        std::thread::scope(|scope| {
            for n in 0..8 {
                scope.spawn(move || write(path, "k", &long(n)).unwrap());
            }
        });
        assert!((0..8).any(|n| read(dir.path(), "k") == Some(long(n))));
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }
}
