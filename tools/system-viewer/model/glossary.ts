// Technical words that appear in the flows, explained in one plain sentence.
// The narration underlines them and shows the meaning on hover.
export interface Term {
  readonly term: string;
  readonly match: readonly string[];
  readonly plain: string;
}

export const glossary: readonly Term[] = [
  // ── events ──
  {
    term: 'Kafka',
    match: ['kafka'],
    plain: 'Como uma esteira: cada acontecimento entra em ordem e quem precisa lê no seu ritmo, até dias depois.',
  },
  {
    term: 'Evento',
    match: ['eventos', 'evento'],
    plain: 'Um aviso curto de que algo aconteceu, como "recado enviado", guardado para quem quiser reagir a ele.',
  },
  {
    term: 'Tópico',
    match: ['tópicos', 'tópico'],
    plain: 'Uma esteira com nome dentro do Kafka, só para um tipo de acontecimento, como recados ou contas.',
  },
  {
    term: 'Partição',
    match: ['partições', 'partição'],
    plain: 'Uma das faixas paralelas de um tópico ou de uma tabela; tudo com a mesma chave cai na mesma faixa e fica em ordem.',
  },
  {
    term: 'Offset',
    match: ['offsets', 'offset'],
    plain: 'O número da posição de um evento na fila, como a senha de atendimento: diz até onde cada leitor já foi.',
  },
  {
    term: 'Consumidor',
    match: ['consumidores', 'consumidor'],
    plain: 'Um programa que lê a esteira de eventos e faz o seu trabalho com cada um deles.',
  },
  {
    term: 'Outbox',
    match: ['caixa de saída (outbox)', 'caixa de saída', 'outbox'],
    plain: 'Uma tabela de avisos a enviar, gravada na mesma transação do dado: ou os dois são salvos, ou nenhum.',
  },
  {
    term: 'Debezium',
    match: ['debezium'],
    plain: 'Programa que acompanha o diário de gravações do banco e leva cada aviso novo para a fila.',
  },
  {
    term: 'Idempotência',
    match: ['chave de idempotência', 'idempotência', 'idempotente'],
    plain: 'Garantia de que repetir o mesmo pedido não faz a coisa duas vezes, como apertar o botão do elevador de novo.',
  },
  {
    term: 'Fan-out',
    match: ['fan-out'],
    plain: 'Copiar uma novidade para a caixa de cada pessoa que deve vê-la, de uma vez, para a leitura ficar rápida.',
  },
  {
    term: 'Pub/sub',
    match: ['pub/sub'],
    plain: 'Um alto-falante: quem publica num canal é ouvido na hora por todos que estão escutando aquele canal.',
  },

  // ── storage ──
  {
    term: 'Cache',
    match: ['cache'],
    plain: 'Uma cópia guardada à mão do que é pedido toda hora, para responder rápido sem ir buscar longe.',
  },
  {
    term: 'TTL',
    match: ['ttl'],
    plain: 'O prazo de validade de um dado: quando vence, ele some sozinho.',
  },
  {
    term: 'Redis',
    match: ['redis'],
    plain: 'Um bloco de anotações na memória, muito rápido, para contadores, cópias rápidas e dados de curta duração.',
  },
  {
    term: 'Cassandra',
    match: ['cassandra'],
    plain: 'Um banco feito para volume enorme, espalhado em muitas máquinas; guarda recados, mensagens, visitas e o chat.',
  },
  {
    term: 'Postgres',
    match: ['postgresql', 'postgres'],
    plain: 'Um banco cuidadoso, que grava tudo ou nada de uma vez; guarda contas, amizades, comunidades e casos.',
  },
  {
    term: 'Transação',
    match: ['transações', 'transação'],
    plain: 'Um pacote de mudanças no banco que vale inteiro ou não vale nada, nunca pela metade.',
  },
  {
    term: 'Cursor',
    match: ['cursores', 'cursor'],
    plain: 'Um marcador de onde a página parou, para a próxima continuar dali sem contar tudo de novo.',
  },
  {
    term: 'OpenSearch',
    match: ['opensearch'],
    plain: 'O motor de busca do Orkult: acha pessoas, comunidades, tópicos e apps pelas palavras.',
  },
  {
    term: 'Índice',
    match: ['índices', 'índice'],
    plain: 'Como o índice de um livro: uma lista arrumada que diz onde está cada coisa sem ler tudo.',
  },
  {
    term: 'Alias',
    match: ['alias'],
    plain: 'Um apelido que aponta para um índice; trocar para onde ele aponta troca o índice sem ninguém perceber.',
  },
  {
    term: 'S3',
    match: ['s3'],
    plain: 'Um grande armário de arquivos, como fotos, onde cada um tem um endereço próprio.',
  },
  {
    term: 'SeaweedFS',
    match: ['seaweedfs'],
    plain: 'O programa que faz o papel do armário S3 na máquina de quem roda o Orkult.',
  },
  {
    term: 'Link assinado',
    match: ['links assinados', 'link assinado'],
    plain: 'Um endereço com um selo que vence logo, para que só quem recebeu consiga usar.',
  },

  // ── talking between pieces ──
  {
    term: 'Envoy',
    match: ['envoy'],
    plain: 'A portaria do Orkult: toda conexão entra por ele, que confere o cadeado, o limite e o caminho certo.',
  },
  {
    term: 'BFF',
    match: ['bff'],
    plain: 'Um servidor feito sob medida para o site: junta o que a página precisa e chama os serviços por trás.',
  },
  {
    term: 'gRPC',
    match: ['grpc'],
    plain: 'A linguagem rápida que os serviços usam para fazer pedidos uns aos outros por dentro.',
  },
  {
    term: 'Protobuf',
    match: ['protobuf'],
    plain: 'O contrato escrito de cada chamada gRPC: diz exatamente que campos vão e voltam.',
  },
  {
    term: 'SSE',
    match: ['sse'],
    plain: 'Uma linha aberta do servidor para o navegador, por onde novidades chegam sem a página perguntar.',
  },
  {
    term: 'Last-Event-ID',
    match: ['last-event-id'],
    plain: 'O número do último aviso que a aba recebeu; ao reconectar, ela pede tudo o que veio depois dele.',
  },
  {
    term: 'Worker',
    match: ['workers', 'worker'],
    plain: 'Um ajudante que trabalha nos bastidores, sem ninguém esperando na tela, como redimensionar fotos.',
  },
  {
    term: 'Job',
    match: ['jobs', 'job'],
    plain: 'Uma tarefa que roda sozinha em horário marcado, como recalcular os visitantes do dia.',
  },
  {
    term: 'SMTP',
    match: ['smtp'],
    plain: 'O jeito padrão de entregar e-mails de um servidor para outro.',
  },
  {
    term: 'Mailpit',
    match: ['mailpit'],
    plain: 'Uma caixa de correio de mentira: recebe todos os e-mails do Orkult para conferir, sem mandar a ninguém.',
  },

  // ── identity and security ──
  {
    term: 'Sessão',
    match: ['sessões', 'sessão'],
    plain: 'O registro de que você entrou na conta neste navegador, para não pedir a senha a cada clique.',
  },
  {
    term: 'Cookie',
    match: ['cookies', 'cookie'],
    plain: 'Um pequeno bilhete que o navegador guarda e mostra de volta a cada pedido, como uma pulseira de festa.',
  },
  {
    term: 'Token',
    match: ['tokens', 'token'],
    plain: 'Um crachá temporário que prova quem você é por pouco tempo, sem mostrar a senha.',
  },
  {
    term: 'Hash',
    match: ['hash'],
    plain: 'Uma impressão digital de um texto: dá para conferir se bate, mas não dá para voltar ao original.',
  },
  {
    term: 'Argon2id',
    match: ['argon2id'],
    plain: 'Um jeito lento de propósito de guardar senhas: conferir uma é rápido, adivinhar milhões fica caríssimo.',
  },
  {
    term: 'TLS',
    match: ['tls'],
    plain: 'O cadeado da conexão: tudo que passa entre o navegador e o Orkult vai embaralhado.',
  },
  {
    term: 'CSP',
    match: ['csp'],
    plain: 'Uma lista que a página entrega ao navegador dizendo de onde ela aceita carregar código e imagens.',
  },
  {
    term: 'Limite',
    match: ['limites', 'limite'],
    plain: 'Um teto de pedidos por tempo, como no caixa eletrônico, para segurar robôs e abusos.',
  },

  // ── apps and outside services ──
  {
    term: 'iframe',
    match: ['iframe'],
    plain: 'Uma janela dentro da página que mostra outro site, isolado: ele não consegue mexer na página de fora.',
  },
  {
    term: 'postMessage',
    match: ['postmessage'],
    plain: 'O bilhete que a janela do app e a página do Orkult trocam, já que uma não pode mexer na outra.',
  },
  {
    term: 'OpenSocial',
    match: ['opensocial'],
    plain: 'O padrão de 2008 para apps de redes sociais: um jeito comum de pedir o perfil, os amigos e guardar dados.',
  },
  {
    term: 'oEmbed',
    match: ['oembed'],
    plain: 'Um pedido simples a um site de vídeos que devolve o título e a miniatura de um link.',
  },
  {
    term: 'RSS',
    match: ['rss', 'atom'],
    plain: 'Um arquivo que blogs e sites publicam com a lista das suas novidades, para outros programas lerem.',
  },
  {
    term: 'Nominatim',
    match: ['nominatim'],
    plain: 'O serviço do OpenStreetMap que transforma um endereço escrito num ponto no mapa.',
  },
  {
    term: 'Leaflet',
    match: ['leaflet'],
    plain: 'A biblioteca que desenha o mapinha na página, juntando os quadradinhos de mapa.',
  },
  {
    term: 'EXIF',
    match: ['exif'],
    plain: 'Dados escondidos dentro de uma foto, como o lugar e a câmera; o Orkult apaga antes de mostrar.',
  },
];
