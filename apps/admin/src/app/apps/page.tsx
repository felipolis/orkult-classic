import { PENDING_APPS_SHOWN } from '@orkult/contracts/app-rules';
import { AppState } from '@orkult/contracts/apps';
import { Frame, SmallButton } from '@orkult/ui';
import type { Metadata } from 'next';
import { reviewApp } from '../../panel/actions.ts';
import { PanelPage } from '../../panel/panel-page.tsx';
import { cardsById, nameOf } from '../../panel/people.ts';
import { requireStaff } from '../../panel/staff.ts';
import { dateWriter } from '../../panel/when.ts';
import { moderation } from '../../server/services.ts';
import styles from './apps.module.css';

/** What the page says after a decision. */
const DONE: Record<string, string> = {
  aprovado: 'Aprovado: o aplicativo já está no diretório.',
  recusado: 'Recusado: o desenvolvedor vê o motivo na página dele.',
  'ja-decidido': 'Alguém da equipe já tinha decidido este aplicativo.',
  mudou: 'O desenvolvedor mandou o cartão de novo enquanto você olhava. Veja como está agora.',
  'e-seu': 'Este aplicativo é seu: outra pessoa da equipe decide sobre ele.',
};

export async function generateMetadata(): Promise<Metadata> {
  await requireStaff();
  return { title: 'Aplicativos' };
}

type AppsPageProps = { searchParams: Promise<{ feito?: string; erro?: string; app?: string }> };

/**
 * The apps waiting for the staff, oldest first: new ones, and approved ones whose card changed,
 * shown as they would become. Each one is opened on its developer's site before deciding.
 */
export default async function AppsPage({ searchParams }: AppsPageProps) {
  const { feito, erro, app: missingReasonFor } = await searchParams;
  const staff = await requireStaff();
  const { apps } = await moderation().listPendingApps({ staffId: staff.userId });
  const [cards, write] = await Promise.all([
    cardsById(apps.map(({ card }) => card?.developerId ?? '')),
    dateWriter(),
  ]);

  return (
    <PanelPage signedInAs={staff.email}>
      <Frame
        title={`Aplicativos esperando (${apps.length}${apps.length < PENDING_APPS_SHOWN ? '' : ' ou mais'})`}
        heading="h1"
        large
      >
        <p className={styles.intro}>
          Abra cada aplicativo no site do desenvolvedor antes de decidir. Só os aprovados entram no
          diretório; até lá, só quem o enviou consegue usá-lo.
        </p>
        {feito && DONE[feito] && (
          <p className={styles.done} role="status">
            {DONE[feito]}
          </p>
        )}
        {apps.length === 0 ? (
          <p className={styles.empty}>Nenhum aplicativo esperando.</p>
        ) : (
          <ol className={styles.list}>
            {apps.map(({ card, cardUrl, canvasUrl, profileUrl, sentAt }) => {
              if (!card) return null;
              const changed = card.state === AppState.APP_STATE_APPROVED;
              return (
                <li key={card.appId} className={styles.app}>
                  {card.thumbnailUrl ? (
                    // biome-ignore lint/performance/noImgElement: a picture on the developer's site.
                    <img
                      className={styles.logo}
                      src={card.thumbnailUrl}
                      alt=""
                      width={120}
                      height={60}
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className={styles.logo} />
                  )}
                  <div className={styles.about}>
                    <p className={styles.title}>
                      {card.title}
                      {changed && <span className={styles.changed}>cartão mudou</span>}
                    </p>
                    <p className={styles.author}>Por {card.author}</p>
                    {card.description && <p>{card.description}</p>}
                    <dl className={styles.facts}>
                      <dt>enviado por</dt>
                      <dd>
                        <a href={`/profile?uid=${card.developerId}`}>
                          {nameOf(cards, card.developerId)}
                        </a>{' '}
                        em {write(new Date(sentAt))}
                      </dd>
                      <dt>cartão</dt>
                      <dd>
                        <a href={cardUrl} rel="noreferrer" target="_blank">
                          {cardUrl}
                        </a>
                      </dd>
                      <dt>página do app</dt>
                      <dd>
                        <a href={canvasUrl} rel="noreferrer" target="_blank">
                          {canvasUrl}
                        </a>
                      </dd>
                      <dt>caixa do perfil</dt>
                      <dd>
                        {profileUrl ? (
                          <a href={profileUrl} rel="noreferrer" target="_blank">
                            {profileUrl}
                          </a>
                        ) : (
                          'não tem'
                        )}
                      </dd>
                    </dl>
                    <form action={reviewApp} className={styles.decide}>
                      <input type="hidden" name="app" value={card.appId} />
                      <input type="hidden" name="sent" value={sentAt} />
                      {erro === 'motivo' && missingReasonFor === card.appId && (
                        <p className={styles.error} role="alert">
                          Para recusar, escreva o motivo.
                        </p>
                      )}
                      <label className={styles.refusal}>
                        Motivo da recusa (o desenvolvedor lê)
                        <textarea name="refusal" rows={2} maxLength={1000} />
                      </label>
                      <div className={styles.buttons}>
                        <SmallButton name="decision" value="aprovar">
                          aprovar
                        </SmallButton>
                        <SmallButton name="decision" value="recusar">
                          recusar
                        </SmallButton>
                      </div>
                    </form>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Frame>
    </PanelPage>
  );
}
