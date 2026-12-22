//! Descarga de poe.ninja, y de ningún otro sitio.

use std::time::Duration;

use reqwest::{Client, redirect::Policy};
use serde_json::Value;
use url::Url;

pub fn client() -> reqwest::Result<Client> {
    // Sin redirecciones: una respuesta 3xx cuenta como fallo y nunca saca la petición de poe.ninja.
    Client::builder()
        .timeout(Duration::from_secs(20))
        .redirect(Policy::none())
        .build()
}

pub async fn fetch(client: &Client, url: &str) -> Result<Value, String> {
    let url = allowed(url).ok_or("dirección no permitida")?;
    let response = client.get(url).send().await.map_err(|e| e.to_string())?;
    if !response.status().is_success() {
        return Err(format!("HTTP {}", response.status().as_u16()));
    }
    response.json().await.map_err(|e| e.to_string())
}

fn allowed(url: &str) -> Option<Url> {
    let url = Url::parse(url).ok()?;
    let origin =
        url.scheme() == "https" && url.host_str() == Some("poe.ninja") && url.port().is_none();
    let anonymous = url.username().is_empty() && url.password().is_none();
    (origin && anonymous && url.path().starts_with("/poe2/api/economy/")).then_some(url)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solo_la_economia_de_poe_ninja() {
        for ok in [
            "https://poe.ninja/poe2/api/economy/leagues",
            "https://poe.ninja/poe2/api/economy/exchange/current/overview?league=HC%20X&type=Currency",
        ] {
            assert!(allowed(ok).is_some(), "{ok}");
        }
        for bad in [
            "http://poe.ninja/poe2/api/economy/leagues",
            "https://poe.ninja.example.com/poe2/api/economy/leagues",
            "https://poe.ninja@example.com/poe2/api/economy/leagues",
            "https://user@poe.ninja/poe2/api/economy/leagues",
            "https://poe.ninja:8443/poe2/api/economy/leagues",
            "https://poe.ninja/poe2/api/economy/../../../otra",
            "https://poe.ninja/poe2/api/economy/%2e%2e/%2E%2E/otra",
            "https://poe.ninja/otra?x=/poe2/api/economy/",
            "file:///poe2/api/economy/leagues",
            "leagues",
        ] {
            assert!(allowed(bad).is_none(), "{bad}");
        }
    }
}
