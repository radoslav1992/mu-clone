/** Rules for playing together. The server decides with these numbers and the client shows them. */
export const PARTY_MAX = 5;
/** Party members within this many steps of a kill share its experience and gold. */
export const SHARE_RANGE = 30;
/** Extra experience for each party member beyond the first who is close enough to share. */
export const PARTY_BONUS = 0.1;
export const CHAT_MAX = 120;
/** How close two heroes must stand to start a trade, and how far apart they may drift before it ends. */
export const TRADE_RANGE = 12;
export const TRADE_LEASH = 20;
/** Each side of a trade is a tray as wide as the bag and this many rows deep. */
export const TRADE_ROWS = 4;
/** How long an invitation or a request to trade waits for an answer. */
export const ASK_MS = 30_000;
