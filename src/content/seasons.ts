/**
 * CD 시즌 발매 목록. 1년에 두 번, 상반기(-1)와 하반기(-2)에 새 CD를 낸다.
 * 시즌 코드는 S + 연도 두 자리 + 반기: 2026년 하반기는 S26-2, 2027년 상반기는 S27-1.
 *
 * 새 시즌을 낼 때는 맨 아래에 하나를 더하면 된다. 마지막 항목이 지금 시즌이다.
 * CD 가장자리에 시즌 코드가, 커버 크레딧에 카탈로그 번호가 찍힌다.
 */

export type SeasonCode = `S${number}-${1 | 2}`;

export type Season = {
  code: SeasonCode;
  /** 커버 크레딧에 찍히는 카탈로그 번호 */
  catalog: string;
};

export const SEASONS: Season[] = [{ code: "S26-2", catalog: "xkrjsznn001" }];

export const CURRENT_SEASON = SEASONS[SEASONS.length - 1];
