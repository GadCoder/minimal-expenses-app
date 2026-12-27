import type { Card, CardFields, CreateCardRequest } from '@expenses/contracts';
import { createContext, type ReactNode, use, useEffect, useRef, useState } from 'react';

import { createCard, deleteCard, getCards, updateCard } from '../../api/cards';
import { useOffline } from '../../offline/offlineContext';
import { useSession } from '../access/SessionProvider';
import { createKeptList, INITIAL_STATE, type KeptState, withDeleted, withItem } from '../keptList';

type Cards = Omit<KeptState<Card>, 'items'> & {
  /** Null until they are known. */
  cards: Card[] | null;
  /** Grows after each change, which may move the payment dates of loaded expenses. */
  revision: number;
  reload: () => Promise<void>;
  /** These reject with the request's error, and need a connection. */
  create: (card: CreateCardRequest) => Promise<Card>;
  update: (id: string, fields: CardFields) => Promise<Card>;
  remove: (id: string) => Promise<void>;
};

const CardsContext = createContext<Cards | null>(null);

/** Shares one list between the month, the forms and the cards screen. */
export function CardsProvider({ children }: { children: ReactNode }) {
  const { authorized } = useSession();
  const offline = useOffline();
  const latestOffline = useRef(offline);
  latestOffline.current = offline;
  const [state, setState] = useState<KeptState<Card>>(INITIAL_STATE);
  const [revision, setRevision] = useState(0);
  const [list] = useState(() =>
    createKeptList<Card>({
      download: () => authorized((token) => getCards(token)),
      cache: offline
        ? {
            read: () => latestOffline.current!.readCards(),
            write: (cards) => latestOffline.current!.saveCards(cards),
          }
        : undefined,
      onChange: setState,
    }),
  );

  useEffect(() => {
    void list.restore();
  }, [list]);

  // Also after a failure, because the request may have arrived.
  const change = <T,>(request: () => Promise<T>, apply: (cards: Card[], result: T) => Card[]) =>
    list.change(request, apply).finally(() => setRevision((count) => count + 1));

  return (
    <CardsContext
      value={{
        cards: state.items,
        loading: state.loading,
        failed: state.failed,
        revision,
        reload: list.reload,
        create: (card) => change(() => authorized((token) => createCard(card, token)), withItem),
        update: (id, fields) => change(() => authorized((token) => updateCard(id, fields, token)), withItem),
        remove: (id) =>
          change(
            () => authorized((token) => deleteCard(id, token)),
            (cards) => withDeleted(cards, id),
          ),
      }}
    >
      {children}
    </CardsContext>
  );
}

export function useCards(): Cards {
  const cards = use(CardsContext);
  if (!cards) throw new Error('useCards requires a CardsProvider.');
  return cards;
}
