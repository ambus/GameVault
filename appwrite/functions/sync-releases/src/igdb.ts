/**
 * Klient IGDB (https://api-docs.igdb.com). Dane logowania są w zmiennych projektu Appwrite:
 * `IGDB_CLIENT_ID` i `IGDB_CLIENT_SECRET`.
 */
import { GAME_TYPE, GameCandidate } from './game-match';

const TOKEN_URL = 'https://id.twitch.tv/oauth2/token';
const API_URL = 'https://api.igdb.com/v4';
const REQUEST_TIMEOUT_MS = 20000;
/** Limit IGDB to 4 zapytania na sekundę */
const REQUEST_INTERVAL_MS = 270;
const PAGE_SIZE = 500;
const SECONDS_IN_HOUR = 3600;

const SEARCH_FIELDS =
  'name,alternative_names.name,platforms,first_release_date,game_type,rating_count,aggregated_rating_count';
const SCORE_FIELDS = ['aggregated_rating', 'aggregated_rating_count', 'rating', 'rating_count'];

interface IgdbScores {
  id: number;
  aggregated_rating?: number;
  aggregated_rating_count?: number;
  rating?: number;
  rating_count?: number;
}

interface IgdbGame extends IgdbScores {
  name: string;
  url?: string;
  game_type?: number;
  version_parent?: IgdbScores;
  parent_game?: IgdbScores;
}

interface IgdbTimeToBeat {
  game_id: number;
  hastily?: number;
  normally?: number;
  completely?: number;
}

/** Oceny w skali 0–100, czasy w godzinach. */
export interface IgdbGameInfo {
  id: number;
  name: string;
  url?: string;
  criticScore?: number;
  criticCount?: number;
  playerScore?: number;
  playerCount?: number;
  hoursMain?: number;
  hoursExtra?: number;
  hoursFull?: number;
}

export class IgdbClient {
  private nextRequestAt = 0;

  private constructor(
    private readonly clientId: string,
    private readonly accessToken: string,
  ) {}

  static async connect(): Promise<IgdbClient> {
    const clientId = process.env['IGDB_CLIENT_ID'];
    const clientSecret = process.env['IGDB_CLIENT_SECRET'];
    if (!clientId || !clientSecret) {
      throw new Error('Brak zmiennych IGDB_CLIENT_ID lub IGDB_CLIENT_SECRET');
    }
    const response = await fetch(TOKEN_URL, {
      method: 'POST',
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: 'client_credentials',
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Twitch odrzucił logowanie do IGDB: HTTP ${response.status}`);
    }
    const { access_token: accessToken } = (await response.json()) as { access_token: string };
    return new IgdbClient(clientId, accessToken);
  }

  /** Wyszukuje jeden tytuł; `search` nie działa w zbiorczym `multiquery` (zwraca puste wyniki). */
  searchGames(title: string, limit = 20): Promise<GameCandidate[]> {
    return this.post<GameCandidate[]>(
      'games',
      `search "${escapeText(title)}"; fields ${SEARCH_FIELDS}; limit ${limit};`,
    );
  }

  /** Oceny i czasy przejścia gier o podanych ID. */
  async getGames(ids: number[]): Promise<Map<number, IgdbGameInfo>> {
    const fields = [
      'name',
      'url',
      'game_type',
      ...SCORE_FIELDS,
      ...SCORE_FIELDS.map((field) => `version_parent.${field}`),
      ...SCORE_FIELDS.map((field) => `parent_game.${field}`),
    ].join();
    const games = await this.getByIds<IgdbGame>('games', 'id', ids, fields);
    const sources = new Map(games.map((game) => [game.id, getDataSources(game)]));
    const sourceIds = [...new Set([...sources.values()].flat().map((source) => source.id))];
    const times = await this.getByIds<IgdbTimeToBeat>(
      'game_time_to_beats',
      'game_id',
      sourceIds,
      'game_id,hastily,normally,completely',
    );
    const timeByGameId = new Map(times.map((time) => [time.game_id, time]));
    return new Map(
      games.map((game) => [
        game.id,
        toGameInfo(game, sources.get(game.id) ?? [game], timeByGameId),
      ]),
    );
  }

  private async getByIds<T>(
    endpoint: string,
    idField: string,
    ids: number[],
    fields: string,
  ): Promise<T[]> {
    const rows: T[] = [];
    for (let start = 0; start < ids.length; start += PAGE_SIZE) {
      const page = ids.slice(start, start + PAGE_SIZE).join();
      rows.push(
        ...(await this.post<T[]>(
          endpoint,
          `fields ${fields}; where ${idField} = (${page}); limit ${PAGE_SIZE};`,
        )),
      );
    }
    return rows;
  }

  private async post<T>(endpoint: string, body: string): Promise<T> {
    const delay = this.nextRequestAt - Date.now();
    if (delay > 0) {
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    this.nextRequestAt = Date.now() + REQUEST_INTERVAL_MS;

    const response = await fetch(`${API_URL}/${endpoint}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Client-ID': this.clientId,
        Authorization: `Bearer ${this.accessToken}`,
      },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(
        `IGDB /${endpoint}: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`,
      );
    }
    return (await response.json()) as T;
  }
}

function escapeText(text: string): string {
  return text.replace(/[\\"]/g, ' ');
}

/**
 * Gry, z których wolno wziąć dane, od najbliższej. Wydania („Ultimate Edition”) i porty zwykle
 * nie mają własnych ocen, więc korzystają z ocen gry podstawowej. DLC i remaki — nie.
 */
function getDataSources(game: IgdbGame): IgdbScores[] {
  const isSameGame = game.game_type === GAME_TYPE.port || game.game_type === GAME_TYPE.expandedGame;
  return [game, game.version_parent, isSameGame ? game.parent_game : undefined].filter(
    (source): source is IgdbScores => source !== undefined,
  );
}

export function toGameInfo(
  game: IgdbGame,
  sources: IgdbScores[],
  timeByGameId: Map<number, IgdbTimeToBeat>,
): IgdbGameInfo {
  const critics = sources.find((source) => source.aggregated_rating !== undefined);
  const players = sources.find((source) => source.rating !== undefined);
  const time = sources
    .map((source) => timeByGameId.get(source.id))
    .find((entry) => entry?.hastily || entry?.normally || entry?.completely);
  return {
    id: game.id,
    name: game.name,
    url: game.url,
    criticScore: round(critics?.aggregated_rating),
    criticCount: critics?.aggregated_rating_count,
    playerScore: round(players?.rating),
    playerCount: players?.rating_count,
    hoursMain: toHours(time?.hastily),
    hoursExtra: toHours(time?.normally),
    hoursFull: toHours(time?.completely),
  };
}

function round(value: number | undefined): number | undefined {
  return value === undefined ? undefined : Math.round(value);
}

/** Do pół godziny, bo krótkie gry (Limbo, INSIDE) mają po 3–4 godziny. */
function toHours(seconds: number | undefined): number | undefined {
  return seconds ? Math.max(0.5, Math.round((seconds / SECONDS_IN_HOUR) * 2) / 2) : undefined;
}
