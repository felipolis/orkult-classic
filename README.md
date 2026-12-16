# Orkult

Uma homenagem ao **Orkut de dezembro de 2008**. Por fora, o visual da época. Por dentro, microsserviços escritos do zero, para estudo.

Sem ligação com o Google nem com o Orkut original.

## O que já funciona

O Orkult é construído em [15 etapas](docs/plan/roadmap.md). Pronta: **1. Base**.

- A tela de login de 2008, a página "Sobre o orkult" e a de endereço não encontrado.
- Tudo em português e em inglês: o site começa no idioma do navegador, e a troca fica no rodapé.
- O caminho inteiro por trás delas: navegador → Envoy → site → Contas → Postgres.

Ainda não dá para criar conta nem entrar: isso é a etapa 2. Até lá, o botão de login e os links de páginas futuras abrem "Página não encontrada".

## Como rodar

Precisa de [Node 26](https://nodejs.org), [pnpm](https://pnpm.io) e [Docker Desktop](https://www.docker.com/products/docker-desktop/) aberto. No Linux também precisa ser o Docker Desktop: no Docker comum, o Envoy não alcança o site.

```sh
pnpm install
pnpm dev
```

Abra **<http://localhost:4700>**. Em <http://localhost:4700/api/health>, `{"status":"ok"}` quer dizer que o caminho até o banco responde.

| Comando           | O que faz                                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| `pnpm dev`        | sobe o Docker, o site e os serviços, e recarrega quando o código muda (os contratos gRPC pedem reiniciar) |
| `pnpm check`      | confere estilo, tipos e testes                                                                            |
| `pnpm test:e2e`   | abre o site no Edge, passando pelo Envoy, e testa como uma pessoa usaria                                  |
| `pnpm format`     | arruma o estilo do código                                                                                 |
| `pnpm infra:down` | desliga o Docker, sem apagar os dados                                                                     |

## Onde está cada coisa

```text
apps/web/              o site (Next.js), única parte que fala com o navegador
services/accounts/     Contas: e-mail, senha e sessões
packages/contracts/    o que os serviços dizem uns aos outros (gRPC)
packages/service-kit/  o que todo serviço repete: início, configuração, banco e saúde
packages/ui/           as peças do castro, o layout de 2007 a 2009, refeitas em CSS
packages/tsconfig/     regras de TypeScript
infra/                 Docker: Envoy e Postgres
docs/                  plano, arquitetura, pesquisa e marca
tools/                 visualizadores da arquitetura
```

Cada serviço tem o próprio banco e o próprio usuário no Postgres. Para entender o sistema todo, abra o passeio animado em [`tools/system-viewer`](tools/system-viewer).
