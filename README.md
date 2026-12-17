# Orkult

Uma homenagem ao **Orkut de dezembro de 2008**. Por fora, o visual da época. Por dentro, microsserviços escritos do zero, para estudo.

Sem ligação com o Google nem com o Orkut original.

## O que já funciona

O Orkult é construído em [15 etapas](docs/plan/roadmap.md). Prontas: **1. Base** e **2. Conta e login**.

- **Criar a conta** com e-mail e senha, e confirmar pelo link que chega por e-mail. A conta só nasce depois disso. O link pede a senha, então um estranho que use o seu endereço não ganha nada.
- **Entrar e sair**, com "Salvar as minhas informações" e limite de tentativas.
- **Recuperar a senha** por um link que vale uma vez só e fecha as sessões abertas.
- Tudo em português e em inglês, dos e-mails às telas. O site começa no idioma do navegador, a troca fica no rodapé, e a escolha fica guardada na conta.

Quem entra ainda vê uma página quase vazia: o perfil e os amigos são a etapa 3. Os links de páginas futuras abrem "Página não encontrada".

## Como rodar

Precisa de [Node 26](https://nodejs.org), [pnpm](https://pnpm.io) e [Docker Desktop](https://www.docker.com/products/docker-desktop/) aberto. No Linux também precisa ser o Docker Desktop: no Docker comum, o Envoy não alcança o site.

```sh
pnpm install
pnpm dev
```

Abra **<http://localhost:4700>**. Nenhum e-mail sai do seu computador: todos caem numa caixa de correio de mentira, em **<http://localhost:4725>**. É lá que está o link para confirmar a conta.

O Docker usa cerca de 1 GB de memória. Em <http://localhost:4700/api/health>, `{"status":"ok"}` quer dizer que o caminho até o banco responde.

| Comando           | O que faz                                                                                                 |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| `pnpm dev`        | sobe o Docker, o site e os serviços, e recarrega quando o código muda (os contratos gRPC pedem reiniciar) |
| `pnpm check`      | confere estilo, tipos e testes                                                                            |
| `pnpm test:e2e`   | abre o site no Edge, passando pelo Envoy, e testa como uma pessoa usaria                                  |
| `pnpm format`     | arruma o estilo do código                                                                                 |
| `pnpm infra:down` | desliga o Docker, sem apagar os dados                                                                     |

## Onde está cada coisa

```text
apps/web/               o site (Next.js), única parte que fala com o navegador
services/accounts/      Contas: e-mail, senha e sessões
services/notifications/ Notificações: por enquanto, só os e-mails
packages/contracts/     o que os serviços dizem uns aos outros (gRPC e eventos)
packages/service-kit/   o que todo serviço repete: início, banco, eventos e saúde
packages/test-kit/      Postgres e Kafka descartáveis para os testes
packages/ui/            as peças do castro, o layout de 2007 a 2009, refeitas em CSS
packages/tsconfig/      regras de TypeScript
infra/                  Docker: Envoy, Postgres, Redis, Kafka, Debezium e Mailpit
docs/                   plano, arquitetura, pesquisa e marca
tools/                  visualizadores da arquitetura
```

Cada serviço tem o próprio banco e o próprio usuário no Postgres. Quando algo acontece num serviço, o aviso é gravado na mesma transação, o Debezium o leva ao Kafka e os outros leem de lá: nenhum aviso se perde, mesmo com uma parte fora do ar. Para entender o sistema todo, abra o passeio animado em [`tools/system-viewer`](tools/system-viewer).
