# Serviços externos: como estão hoje

Conferido em 09/12/2026 nas páginas oficiais. Fiz um GET por endpoint, para ver se responde.

## 1. RSS do Google Notícias: NÃO usar no servidor

- O feed `news.google.com/rss/search?...` ainda responde 200 com XML.
- O Google não documenta esse feed oficialmente.
- O `news.google.com/robots.txt` tem `Disallow: /` para `User-agent: *` e libera só `/`, `/home`, `/topics/`, `/publications/`, `/stories/` e `/about`. O caminho `/rss/` está bloqueado.
- Os Termos do Google (policies.google.com/terms, em vigor desde 30/07/2026), seção "Don't abuse our services", proíbem acesso automatizado contrário a instruções legíveis por máquina.
- **Consequência:** o job de hora em hora do bloco de notícias da comunidade violaria os Termos. A decisão de troca está no domínio 6.

## 2. oEmbed do YouTube: funciona

- `youtube.com/oembed?url=...&format=json` responde sem chave, com `title`, `author_name`, `thumbnail_url` (480×360) e `html`.
- Não é documentado oficialmente e não tem limite publicado.
- Regras do player (developers.google.com/youtube/terms/required-minimum-functionality):
  - mandar `Referer`, com `Referrer-Policy: strict-origin-when-cross-origin`;
  - área mínima de 200×200; 480×270 é o recomendado para 16:9.
- Developer Policies: não esconder a atribuição; dados guardados por no máximo 30 dias e atualizados.
- **Ajuste:** renovar o título salvo em até 30 dias.

## 3. Nominatim: funciona, com regras

Política: operations.osmfoundation.org/policies/nominatim/ (Last-Modified 29/11/2026).

- No máximo 1 requisição por segundo.
- User-Agent próprio que identifique o app.
- Guardar os resultados em cache.
- Proibido: autocomplete, consultas sistemáticas e scraping.
- Atribuição ODbL.
- O app precisa conseguir desligar o serviço sem nova versão.
- Não enviar dados pessoais.

**Ajustes:**

- User-Agent `Orkult/<versão> (+repositório)`;
- opção na configuração para desligar o geocoding;
- campo de endereço sem autocomplete;
- geocodificar uma vez, ao salvar o evento ou a cidade do perfil (mapa dos amigos). O limite de 1 por segundo vale para os dois juntos, no pacote `packages/geocoding`.

## 4. Tiles do OpenStreetMap: funciona, com regras

Política: operations.osmfoundation.org/policies/tiles/ (Last-Modified 29/11/2026).

- "© OpenStreetMap contributors" visível no mapa.
- Só HTTPS.
- Mandar `Referer`.
- Respeitar o cache, ou guardar os tiles por pelo menos 7 dias.
- Proibido: baixar em massa e pré-carregar.
- Sem garantia de serviço; pode haver bloqueio sem aviso.
- Um mapa Leaflet pequeno na página de evento é uso aceito.

**Ajuste:** URL dos tiles configurável. As alternativas estão listadas na wiki do OSM e em switch2osm.org.

## 5. SaferNet Brasil

- O canal de denúncia é `https://new.safernet.org.br/denuncie`.
- `denuncie.org.br` redireciona para ele.
