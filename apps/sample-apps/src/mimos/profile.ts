import '../shared/app.css';
import './mimos.css';
import { canvasButton, firstName, note, problemOf, profileBox, startApp } from '../shared/app.ts';
import { h, show } from '../shared/dom.ts';
import { giftOf, pictureOf, receivedBy, SENT_KEY } from './gifts.ts';

/** The newest gifts that fit in one row beside the picture. */
const SHOWN = 6;

/** The box on a profile: the gifts the owner got, and a button to send one or see them all. */
const app = startApp();
if (app) {
  const { orkult, root } = app;
  void (async () => {
    try {
      const [[viewer], [owner], friends] = await Promise.all([
        orkult.people('viewer'),
        orkult.people('owner'),
        orkult.people('ownerFriends'),
      ]);
      if (!viewer || !owner) throw new Error('No viewer or owner');
      const own = viewer.userId === owner.userId;
      const received = receivedBy(
        owner.userId,
        friends,
        await orkult.getData('ownerFriends', [SENT_KEY]),
      );
      show(
        root,
        profileBox(
          'mimos',
          received.length === 0
            ? h(
                'p',
                { className: 'muted' },
                own
                  ? 'Você ainda não ganhou nenhum mimo.'
                  : `${firstName(owner)} ainda não ganhou nenhum mimo.`,
              )
            : h(
                'ul',
                { className: 'shelf' },
                ...received.slice(0, SHOWN).map((sent) => {
                  const gift = giftOf(sent.gift);
                  const said = `${gift?.name ?? 'um mimo'} de ${sent.from.name}${sent.note ? `: “${sent.note}”` : ''}`;
                  return h(
                    'li',
                    { attrs: { title: said } },
                    gift &&
                      h('img', {
                        attrs: { src: pictureOf(gift), alt: said, width: '48', height: '48' },
                      }),
                  );
                }),
              ),
          h(
            'div',
            { className: 'actions' },
            canvasButton(
              orkult,
              own ? 'ver meus mimos' : `mandar um mimo para ${firstName(owner)}`,
            ),
            received.length > 0 &&
              h(
                'span',
                { className: 'muted' },
                `${received.length} ${received.length === 1 ? 'mimo' : 'mimos'}`,
              ),
          ),
        ),
      );
    } catch (error) {
      show(root, note(problemOf(error), true));
    }
  })();
}
