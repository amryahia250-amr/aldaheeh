const TOKEN_KEY = 'edahih_session_token';

export function getStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_KEY) || localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string) {
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // ignore storage errors
  }
}

export function clearStoredToken() {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export async function apiRequest<T = any>(
  url: string,
  options: {
    method?: string;
    body?: any;
    auth?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, auth = true } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    throw new ApiError(data?.error || 'حدث خطأ أثناء الاتصال بالخادم', res.status);
  }

  return data as T;
}

export async function uploadFileAsAdmin(file: File, folder = 'general'): Promise<{ url: string; size: string }> {
  return new Promise((resolve, reject) => {
    if (file.size > 4 * 1024 * 1024) {
      reject(new Error('حجم الملف يتجاوز 4 ميجابايت. للملفات الأكبر يمكنك وضع رابط مباشر أو رابط YouTube/Vimeo.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const resultStr = String(reader.result || '');
        const base64 = resultStr.split(',')[1];
        const uploaded = await apiRequest<{ url: string; size: string }>('/api/upload', {
          method: 'POST',
          body: {
            fileName: file.name,
            fileBase64: base64,
            contentType: file.type || 'application/octet-stream',
            folder,
          },
        });
        resolve(uploaded);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('تعذر قراءة الملف'));
    reader.readAsDataURL(file);
  });
}

export async function uploadStudentHomeworkFile(file: File): Promise<{ url: string; size: string }> {
  if (file.size > 3 * 1024 * 1024) {
    throw new Error('حجم ملف حل الواجب يجب ألا يتجاوز 3 ميجابايت');
  }
  return uploadFileAsAdmin(file, 'student-homework');
}

export async function uploadTicketAttachment(file: File): Promise<{ url: string; size: string; file_type: string; file_name: string }> {
  if (file.size > 3 * 1024 * 1024) {
    throw new Error('حجم المرفق يجب ألا يتجاوز 3 ميجابايت');
  }
  const uploaded = await uploadFileAsAdmin(file, 'ticket-attachments');
  return {
    ...uploaded,
    file_name: file.name,
    file_type: file.type === 'application/pdf' ? 'pdf' : 'image',
  };
}
