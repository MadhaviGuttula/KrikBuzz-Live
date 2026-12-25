const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('kb_token');
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });

  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: res.statusText }));
    const err = new Error(body.error || 'Request failed') as Error & { status: number; body: unknown };
    err.status = res.status;
    err.body = body;
    throw err;
  }

  return res.json() as Promise<T>;
}

// ─── Auth ────────────────────────────────────────────────────────────────────
export const auth = {
  signup: (data: { email: string; password: string; name: string }) =>
    request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  login: (data: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

// ─── Matches ─────────────────────────────────────────────────────────────────
export const matches = {
  list: () => request<{ matches: MatchSummary[] }>('/api/matches'),
  get: (id: string) => request<MatchDetail>(`/api/matches/${id}`),
  balls: (id: string, since = 0) =>
    request<{ balls: Delivery[] }>(`/api/matches/${id}/balls?since=${since}`),
  leaderboard: (id: string) =>
    request<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${id}/leaderboard`),
  predict: (id: string, data: PredictionRequest) =>
    request<Prediction>(`/api/matches/${id}/predictions`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  predictions: (id: string) =>
    request<{ predictions: Prediction[] }>(`/api/matches/${id}/predictions`),
  chat: (id: string, text: string) =>
    request<ChatMessage>(`/api/matches/${id}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),
  chatHistory: (id: string) =>
    request<{ messages: ChatMessage[] }>(`/api/matches/${id}/chat`),
  ask: (id: string, question: string) =>
    request<{ question: string; answer: string }>(`/api/matches/${id}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
};

// ─── Admin ────────────────────────────────────────────────────────────────────
export const admin = {
  stats: () => request<AdminStats>('/api/admin/stats'),
  users: () => request<{ users: User[] }>('/api/admin/users'),
  matches: () => request<{ matches: MatchSummary[] }>('/api/admin/matches'),
  simulator: (action: 'start' | 'stop') =>
    request<{ status: string }>('/api/admin/simulator', {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
  updateRole: (userId: string, role: string) =>
    request<User>(`/api/admin/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
};

// ─── Types ────────────────────────────────────────────────────────────────────
export interface User {
  id: string;
  email: string;
  name: string;
  role: 'fan' | 'admin';
}

export interface MatchSummary {
  id: string;
  slug: string;
  title: string;
  status: string;
  format: string;
  venue: string;
  homeTeam: { id: string; name: string; shortName: string };
  awayTeam: { id: string; name: string; shortName: string };
}

export interface InningsSummary {
  inningsNumber: number;
  battingTeam: { name: string; shortName: string };
  runs: number;
  wickets: number;
  overs: number;
  balls: number;
  extras: number;
  runRate: number;
  strikerName: string;
  nonStrikerName: string;
  bowlerName: string;
  status: string;
  targetRuns: number | null;
}

export interface MatchDetail extends MatchSummary {
  currentInnings: number;
  innings: InningsSummary[];
}

export interface Delivery {
  id: string;
  matchId: string;
  seq: number;
  inningsNumber: number;
  overNumber: number;
  ballNumber: number;
  runs: number;
  extras: number;
  extraType: string | null;
  totalRuns: number;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
  dismissedPlayer: string | null;
  batsmanName: string;
  bowlerName: string;
  commentary: string | null;
  createdAt: string;
}

export interface Prediction {
  id: string;
  matchId: string;
  userId: string;
  inningsNumber: number;
  overNumber: number;
  bucket: string;
  actualRuns: number | null;
  actualBucket: string | null;
  points: number;
  status: string;
  createdAt: string;
}

export interface PredictionRequest {
  innings: number;
  over: number;
  bucket: string;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
}

export interface ChatMessage {
  id: string;
  text: string;
  username: string;
  createdAt: string;
}

export interface AdminStats {
  users: number;
  matches: number;
  deliveries: number;
  predictions: number;
  chatMessages: number;
}
