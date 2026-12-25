<div align="center">

<img src="docs/images/logo.webp" alt="orkult" width="320">

# Orkult Classic

**The Orkut of December 2008, rebuilt from scratch.**

Leave a scrap, write a testimonial, join the "I Love Coffee" community.<br>
Outside, the look of the time. Inside, 15 microservices.

[![check](https://github.com/felipolis/orkult-classic/actions/workflows/check.yml/badge.svg)](https://github.com/felipolis/orkult-classic/actions/workflows/check.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Next.js](https://img.shields.io/badge/Next.js-000?logo=nextdotjs)](https://nextjs.org)
[![NestJS](https://img.shields.io/badge/NestJS-e0234e?logo=nestjs&logoColor=white)](https://nestjs.com)
[![Kafka](https://img.shields.io/badge/Kafka-231f20?logo=apachekafka)](https://kafka.apache.org)
[![license: MIT](https://img.shields.io/badge/license-MIT-b5179e)](LICENSE)

[Português](README.md) · **English**

<img src="docs/images/home.webp" alt="Alice's home page: friends, communities, a friend request, events and an open chat" width="900">

</div>

## Why

Orkut was Google's social network, and for years the biggest one in Brazil. It closed in 2014 and took the scrapbooks, the testimonials and the communities with it. This study project rebuilds it as it was at the end of 2008, on top of a system like a real social network's.

Every screen comes from [research on the period](docs/research/orkut.md) (in Portuguese). Whatever no source confirms is marked there as a guess.

## What it has

|                          |                                                                             |
| ------------------------ | --------------------------------------------------------------------------- |
| 📝 **Scraps**            | With colors, smileys, photos and videos. The counter moves by itself.       |
| 💬 **Testimonials**      | A friend writes one, you accept it, and only then it shows on your profile. |
| ⭐ **Fans and karma**    | Trusty, cool and sexy. Nobody knows who gave what.                          |
| 👥 **Communities**       | Forum, polls, events, owner and moderators.                                 |
| 👀 **Recent visitors**   | Who passed by your profile, and its views yesterday and last week.          |
| 💘 **Crushes**           | A secret list: if two people pick each other, both find out.                |
| 📷 **Photos and videos** | Albums, comments and tagged friends.                                        |
| 🟢 **Chat**              | Live, in the corner of the screen, open from one page to the next.          |
| 🎮 **Apps**              | Four small games, and a guide for whoever wants to make one.                |

There are also messages, search, events, abuse reports and a staff panel. The site speaks Portuguese and English; the staff panel, only Portuguese. **[See everything it does »](docs/features.md)** (in Portuguese)

<table>
<tr>
<td width="50%"><img src="docs/images/profile.webp" alt="Ben's profile, with status, karma, photos, friends and communities"><br><sub>A profile, with fans, karma and photos</sub></td>
<td width="50%"><img src="docs/images/community.webp" alt="The I Love Coffee community, with description, forum, polls and members"><br><sub>A community, with forum and polls</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/album.webp" alt="The album of a weekend at the beach"><br><sub>A photo album</sub></td>
<td width="50%"><img src="docs/images/event.webp" alt="A picnic at Ibirapuera, with a map and each guest's answer"><br><sub>An event, with map and guests</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/game.webp" alt="A game of tic-tac-toe between Alice and Ben"><br><sub>Tic-tac-toe, one of the four apps</sub></td>
<td width="50%"><img src="docs/images/topic.webp" alt="A topic on how everyone takes their coffee, with four replies"><br><sub>A forum topic</sub></td>
</tr>
</table>

## Running it

You need [Node 26](https://nodejs.org), [pnpm](https://pnpm.io) and [Docker Desktop](https://www.docker.com/products/docker-desktop/), open. On Linux it has to be Docker Desktop too.

```sh
git clone https://github.com/felipolis/orkult-classic.git
cd orkult-classic
pnpm install
pnpm dev
```

Open **<http://localhost:4700>**. There is no service to sign up for and nothing to configure.

> [!NOTE]
> The first run takes a while: Docker downloads several programs, about 8.5 GB on disk. While running it uses around 5 GB of memory; a computer with 16 GB is ideal.

### Start with friends

With `pnpm dev` running, in another terminal:

```sh
pnpm sample-people
```

It creates 12 made-up people, with photos, friendships, scraps, communities and conversations. Sign in as one of them:

| Who                                                       | E-mail              | Password                    |
| --------------------------------------------------------- | ------------------- | --------------------------- |
| **Alice**, the best one to start with                     | `alice@example.com` | `orkult-sample`             |
| **Ben**, to chat with Alice                               | `ben@example.com`   | `orkult-sample`             |
| **Lu**, of the [staff panel](http://admin.localhost:4700) | `lu@example.com`    | `quintal com jabuticabeira` |

The panel also asks for the code on Lu's phone: `pnpm staff-code lu@example.com` shows it.

Want to see the site full? `pnpm sample-crowd` creates 300 more people around Nina (`nina@example.com`, password `orkult-sample`).

Rather create your own account? No e-mail leaves your computer: the confirmation link lands in a pretend mailbox, at <http://localhost:4725>.

Done with it? `pnpm clean:all` deletes about 17 GB: the dependencies, the builds, the Docker images and build cache, and **all local data, your accounts included**. The code stays. Close `pnpm dev` and your editor first; to come back, run `pnpm install` and `pnpm dev`. On Windows, Docker's share (about 12 GB) is free for Docker to use again, but its disk file may not shrink by itself.

## How it works inside

```mermaid
flowchart TB
  browser(["🌐 browser"])
  envoy{{"<b>Envoy</b><br/><small>front door</small>"}}
  web["<b>Site</b><br/><small>Next.js</small>"]
  admin["<b>Staff panel</b><br/><small>Next.js</small>"]

  subgraph services["15 microservices"]
    subgraph people["People"]
      accounts["<b>Accounts</b><br/><small>Postgres</small>"]
      profiles["<b>Profile</b><br/><small>Postgres · Cassandra</small>"]
      friends["<b>Friends</b><br/><small>Postgres</small>"]
      accounts ~~~ profiles ~~~ friends
    end
    subgraph talk["Conversations"]
      scraps["<b>Scraps</b><br/><small>Cassandra · Postgres</small>"]
      messages["<b>Messages</b><br/><small>Cassandra</small>"]
      chat["<b>Chat</b><br/><small>Cassandra · Postgres</small>"]
      scraps ~~~ messages ~~~ chat
    end
    subgraph content["Content"]
      communities["<b>Communities</b><br/><small>Postgres · Cassandra</small>"]
      media["<b>Media</b><br/><small>Postgres · Cassandra</small>"]
      events["<b>Events</b><br/><small>Postgres</small>"]
      apps["<b>Apps</b><br/><small>Postgres · Cassandra</small>"]
      search["<b>Search</b><br/><small>OpenSearch</small>"]
      communities ~~~ media ~~~ events ~~~ apps ~~~ search
    end
    subgraph backstage["Backstage"]
      notifications["<b>Notifications</b><br/><small>Postgres · Cassandra</small>"]
      moderation["<b>Moderation</b><br/><small>Postgres</small>"]
      staff["<b>Staff</b><br/><small>Postgres</small>"]
      live["<b>Live</b><br/><small>Redis</small>"]
      notifications ~~~ moderation ~~~ staff ~~~ live
    end
  end

  kafka[/"<b>Kafka</b><br/><small>event queue</small>"/]
  redis[("<b>Redis</b><br/><small>cache, limits, presence</small>")]
  files[("<b>SeaweedFS</b><br/><small>photos</small>")]

  browser --> envoy
  envoy --> web & admin
  web & admin -- gRPC --> services
  services <-- "events" --> kafka
  services --> redis & files

  classDef door fill:#b5179e,stroke:#7a0f6a,color:#fff
  classDef page fill:#4a7ebb,stroke:#2f5a8f,color:#fff
  classDef service fill:#e8f1fb,stroke:#7ba3d0,color:#12324f
  classDef store fill:#fff4d6,stroke:#d9a520,color:#4a3600
  classDef group fill:none,stroke:#7ba3d0
  class envoy door
  class web,admin page
  class accounts,profiles,friends,scraps,messages,chat,communities,media,events,apps,search,notifications,moderation,staff,live service
  class kafka,redis,files store
  class services,people,talk,content,backstage group
```

Under the name of each service is the database where it keeps what is its own.

The browser only talks to **Envoy**, the front door. Behind it, the site builds the pages and asks each service over gRPC. Each service looks after one part and **has its own database**.

When something happens, the service tells the others through **Kafka**, without waiting for them. **No event is lost**, even with a part down: services on Postgres write the event in the same transaction as the data, and Debezium takes it to Kafka; scraps and messages, on Cassandra, send it to Kafka first and write the text after.

**Everything in there speaks encrypted**, even on your computer. Each piece has a certificate, which works like a badge: it says its name and proves it is one of ours. A badge alone is not enough, though: each service only answers the callers on its list, in [`callers.ts`](packages/contracts/src/callers.ts). `pnpm dev` makes the certificates the first time and keeps them in `infra/local/identities/`, on your computer only, out of Git.

| Part                       | Built with                                                |
| -------------------------- | --------------------------------------------------------- |
| Site and staff panel       | Next.js, React and plain CSS                              |
| Services                   | TypeScript, NestJS and gRPC                               |
| Accounts, friends, events… | Postgres                                                  |
| Scraps, messages, chat     | Cassandra                                                 |
| Limits, cache, presence    | Redis                                                     |
| Events between services    | Kafka and Debezium                                        |
| Search                     | OpenSearch                                                |
| Photos                     | SeaweedFS (S3)                                            |
| Tests                      | Vitest, with real databases in containers, and Playwright |

**To watch it happen, open the animated tour** (in Portuguese): 74 stories, like "leaving a scrap" or "Kafka went down", told step by step.

<img src="docs/images/viewer.webp" alt="The animated tour: the map of the services lights up along the path of a scrap, and a card explains each step">

```sh
pnpm --filter @orkult/system-viewer dev
```

It runs at <http://localhost:4810>.

## License

[MIT](LICENSE): use, copy and change it freely, keeping the copyright notice.

A fan's homage, not related to Google or to the original Orkut. The Orkut name and brand belong to Google and are not part of the license. No account, photo or scrap of that time is here, and the people in the pictures do not exist: they were made by AI.
