/** The scrap the alert tells of, as the page gets it. */
export type LatestScrap = {
  authorId: string;
  author: string;
  /** Made safe by Recados. */
  html: string;
  sentAt: number;
};
