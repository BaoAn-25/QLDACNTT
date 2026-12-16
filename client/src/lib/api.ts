import type { Role } from '../types';

export const FALLBACK_IMG = '/images/menu/ca-phe-sua-da.jpg';

export const ROLE_LABEL: Record<Role, string> = {
  admin: 'Quản lý (Admin)',
  thu_ngan: 'Thu ngân',
  pha_che: 'Pha chế',
  kho: 'Nhân viên kho',
  khach_hang: 'Khách hàng',
};

export function money(n: number | null | undefined): string {
  return Math.round(Number(n) || 0).toLocaleString('vi-VN') + 'đ';
}

export function homeOf(role: Role): string {
  if (role === 'khach_hang') return '/order';
  if (role === 'pha_che') return '/bar';
  if (role === 'kho') return '/admin#kho';
  if (role === 'admin') return '/admin';
  return '/pos';
}

export async function api<T = any>(
  url: string,
  opt: { method?: string; body?: unknown; public?: boolean } = {}
): Promise<T> {
  const res = await fetch(url, {
    method: opt.method || (opt.body !== undefined ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json' },
    body: opt.body !== undefined ? JSON.stringify(opt.body) : undefined,
  });
  if (res.status === 401 && !opt.public) {
    if (window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
    throw new Error('Phiên đăng nhập đã hết hạn');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Lỗi ${res.status}`);
  return data as T;
}
