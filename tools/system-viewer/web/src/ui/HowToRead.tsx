// First-visit guide: four ideas that make the picture readable. Opens again
// from "Como ler" in the top bar.
import { Columns3, MousePointerClick, Play, Send, X } from 'lucide-react';
import { player } from '../playback/player.ts';

const KEY = 'orkult-viewer-intro-seen';

export function introSeen(): boolean {
  return localStorage.getItem(KEY) === '1';
}

const IDEAS = [
  {
    icon: Columns3,
    title: 'Da esquerda para a direita',
    text: 'Cada faixa é um tipo de peça: o site onde a pessoa clica, a porta de entrada, os serviços do Orkult, onde os dados ficam e os serviços de fora.',
  },
  {
    icon: Send,
    title: 'Cada bolinha é uma mensagem',
    text: 'Uma peça manda algo para outra. A cor diz o tipo: pedido, resposta, fila de eventos, banco, trabalho pesado. A lista de cores fica em Opções.',
  },
  {
    icon: Play,
    title: 'Uma história em capítulos',
    text: 'O fluxo para no começo de cada capítulo e a legenda embaixo explica cada passo. Palavras sublinhadas mostram o significado ao passar o mouse.',
  },
  {
    icon: MousePointerClick,
    title: 'Clique em qualquer peça',
    text: 'Você vê o que ela faz e o que chegou nela: linhas gravadas no banco, eventos na fila, chaves no cache, arquivos guardados.',
  },
];

export function HowToRead({ onClose }: { onClose: () => void }) {
  const close = (start: boolean) => {
    localStorage.setItem(KEY, '1');
    onClose();
    if (start) player.selectFlow('send-scrap', false);
  };
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="intro-title" onClick={() => close(false)}>
      <div className="intro" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="icon-btn intro-close" onClick={() => close(false)} aria-label="Fechar">
          <X size={16} />
        </button>
        <div className="intro-kicker">Como ler esta tela</div>
        <h2 id="intro-title">Veja o que acontece por trás de cada clique</h2>
        <p className="intro-lead">
          O Orkult é o Orkut de dezembro de 2008, redesenhado como muitas peças pequenas que conversam entre si. Escolha uma
          ação, como deixar um recado, e acompanhe cada mensagem trocada até o resultado aparecer na tela de alguém.
        </p>
        <div className="intro-grid">
          {IDEAS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="intro-card">
              <span className="intro-icon">
                <Icon size={18} />
              </span>
              <b>{title}</b>
              <p>{text}</p>
            </div>
          ))}
        </div>
        <div className="intro-actions">
          <button type="button" className="primary-btn" onClick={() => close(true)}>
            <Play size={15} /> Começar por “Deixar um recado”
          </button>
          <button type="button" className="ghost-btn" onClick={() => close(false)}>
            Explorar sozinho
          </button>
        </div>
      </div>
    </div>
  );
}
