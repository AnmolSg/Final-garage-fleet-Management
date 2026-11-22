import { Injectable, signal } from '@angular/core';
import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  GoogleAuthProvider,
  User,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import oauthFirebaseConfig from '../../firebase-oauth-config.json';

export const GMAIL_SCOPES = [
  'https://mail.google.com/',
  'https://www.googleapis.com/auth/gmail.addons.current.action.compose',
  'https://www.googleapis.com/auth/gmail.addons.current.message.action',
  'https://www.googleapis.com/auth/gmail.addons.current.message.metadata',
  'https://www.googleapis.com/auth/gmail.addons.current.message.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/gmail.insert',
  'https://www.googleapis.com/auth/gmail.labels',
  'https://www.googleapis.com/auth/gmail.metadata',
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.settings.basic',
  'https://www.googleapis.com/auth/gmail.settings.sharing',
];

export interface GmailMessageSummary {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  to: string;
  date: string;
  snippet: string;
  bodyText: string;
  isUnread: boolean;
  labelIds: string[];
}

export interface GmailComposeDraft {
  to: string;
  subject: string;
  body: string;
  contextLabel?: string;
}

interface GmailApiHeader {
  name: string;
  value: string;
}

interface GmailApiPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailApiPart[];
}

interface GmailApiMessage {
  id: string;
  threadId: string;
  snippet?: string;
  labelIds?: string[];
  payload?: {
    headers?: GmailApiHeader[];
    mimeType?: string;
    body?: { data?: string };
    parts?: GmailApiPart[];
  };
}

@Injectable({ providedIn: 'root' })
export class GmailService {
  private readonly oauthApp: FirebaseApp;
  private readonly oauthAuth: Auth;
  private readonly provider: GoogleAuthProvider;

  // In-memory token cache ONLY (never localStorage or sessionStorage)
  private cachedAccessToken: string | null = null;
  private isSigningInFlag = false;

  readonly isConnected = signal<boolean>(false);
  readonly needsAuth = signal<boolean>(true);
  readonly isSigningIn = signal<boolean>(false);
  readonly userEmail = signal<string>('');
  readonly userName = signal<string>('');
  readonly userPhoto = signal<string>('');

  readonly isLoadingMessages = signal<boolean>(false);
  readonly isSending = signal<boolean>(false);
  readonly messages = signal<GmailMessageSummary[]>([]);
  readonly selectedMessage = signal<GmailMessageSummary | null>(null);
  readonly errorMsg = signal<string | null>(null);
  readonly statusMsg = signal<string | null>(null);

  // Shared Compose Modal state (accessible from Invoices, Suppliers, Vehicles, or Gmail tab)
  readonly isComposeOpen = signal<boolean>(false);
  readonly composeDraft = signal<GmailComposeDraft>({
    to: '',
    subject: '',
    body: '',
  });

  constructor() {
    const existing = getApps().find((a) => a.name === 'gmail-oauth');
    this.oauthApp =
      existing || initializeApp(oauthFirebaseConfig, 'gmail-oauth');
    this.oauthAuth = getAuth(this.oauthApp);

    this.provider = new GoogleAuthProvider();
    for (const scope of GMAIL_SCOPES) {
      this.provider.addScope(scope);
    }
    this.provider.setCustomParameters({ prompt: 'consent' });

    onAuthStateChanged(this.oauthAuth, (user: User | null) => {
      if (user && this.cachedAccessToken) {
        this.userEmail.set(user.email || '');
        this.userName.set(user.displayName || user.email || 'Fleet Admin');
        this.userPhoto.set(user.photoURL || '');
        this.isConnected.set(true);
        this.needsAuth.set(false);
      } else if (!this.isSigningInFlag) {
        this.cachedAccessToken = null;
        this.isConnected.set(false);
        this.needsAuth.set(true);
      }
    });
  }

  async signInWithGoogle(): Promise<boolean> {
    this.errorMsg.set(null);
    this.statusMsg.set(null);
    this.isSigningInFlag = true;
    this.isSigningIn.set(true);

    try {
      const result = await signInWithPopup(this.oauthAuth, this.provider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('Could not obtain Gmail access token from Google Sign-In.');
      }
      this.cachedAccessToken = credential.accessToken;
      this.userEmail.set(result.user.email || '');
      this.userName.set(result.user.displayName || result.user.email || 'Fleet Admin');
      this.userPhoto.set(result.user.photoURL || '');
      this.isConnected.set(true);
      this.needsAuth.set(false);
      await this.loadMessages('INBOX', '');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      this.errorMsg.set(msg);
      this.isConnected.set(false);
      this.needsAuth.set(true);
      return false;
    } finally {
      this.isSigningInFlag = false;
      this.isSigningIn.set(false);
    }
  }

  async disconnect(): Promise<void> {
    this.cachedAccessToken = null;
    this.isConnected.set(false);
    this.needsAuth.set(true);
    this.userEmail.set('');
    this.userName.set('');
    this.userPhoto.set('');
    this.messages.set([]);
    this.selectedMessage.set(null);
    await signOut(this.oauthAuth);
  }

  openComposeWithDraft(draft: GmailComposeDraft): void {
    this.composeDraft.set({ ...draft });
    this.isComposeOpen.set(true);
    this.errorMsg.set(null);
    this.statusMsg.set(null);
  }

  closeCompose(): void {
    this.isComposeOpen.set(false);
  }

  private getTokenOrPrompt(): string | null {
    if (!this.cachedAccessToken) {
      this.isConnected.set(false);
      this.needsAuth.set(true);
      this.errorMsg.set('Please sign in with Google to access Gmail.');
      return null;
    }
    return this.cachedAccessToken;
  }

  async loadMessages(label: 'INBOX' | 'SENT' | 'ALL' = 'INBOX', query = ''): Promise<void> {
    const token = this.getTokenOrPrompt();
    if (!token) return;

    this.isLoadingMessages.set(true);
    this.errorMsg.set(null);

    try {
      const params = new URLSearchParams({ maxResults: '15' });
      if (label !== 'ALL') {
        params.append('labelIds', label);
      }
      if (query.trim()) {
        params.append('q', query.trim());
      }

      const listRes = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (listRes.status === 401) {
        this.cachedAccessToken = null;
        this.isConnected.set(false);
        this.needsAuth.set(true);
        throw new Error('Gmail session expired. Please sign in with Google again.');
      }

      if (!listRes.ok) {
        const errBody = await listRes.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || `Gmail API error (${listRes.status})`);
      }

      const listData = (await listRes.json()) as { messages?: Array<{ id: string; threadId: string }> };
      const stubs = listData.messages || [];

      if (stubs.length === 0) {
        this.messages.set([]);
        this.selectedMessage.set(null);
        return;
      }

      const detailed = await Promise.all(
        stubs.slice(0, 15).map(async (stub) => {
          const msgRes = await fetch(
            `https://gmail.googleapis.com/gmail/v1/users/me/messages/${stub.id}?format=full`,
            {
              headers: { Authorization: `Bearer ${token}` },
            }
          );
          if (!msgRes.ok) return null;
          const raw = (await msgRes.json()) as GmailApiMessage;
          return this.mapGmailMessage(raw);
        })
      );

      const valid = detailed.filter((m): m is GmailMessageSummary => m !== null);
      this.messages.set(valid);
      if (valid.length > 0 && !this.selectedMessage()) {
        this.selectedMessage.set(valid[0]);
      } else if (valid.length === 0) {
        this.selectedMessage.set(null);
      }
    } catch (err) {
      this.errorMsg.set(err instanceof Error ? err.message : 'Failed to load Gmail messages.');
    } finally {
      this.isLoadingMessages.set(false);
    }
  }

  async sendEmailConfirmed(params: {
    to: string;
    subject: string;
    body: string;
  }): Promise<{ success: boolean; error?: string }> {
    const token = this.getTokenOrPrompt();
    if (!token) {
      return { success: false, error: 'Sign in with Google first to send via Gmail.' };
    }

    const toClean = params.to.trim();
    const subjectClean = params.subject.trim() || '(No Subject)';
    if (!toClean) {
      return { success: false, error: 'Recipient email address is required.' };
    }

    this.isSending.set(true);
    this.errorMsg.set(null);
    this.statusMsg.set(null);

    try {
      const mimeLines = [
        `To: ${toClean}`,
        `Subject: ${this.encodeMimeHeader(subjectClean)}`,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset="UTF-8"',
        'Content-Transfer-Encoding: 7bit',
        '',
        params.body || '',
      ];
      const rawMessage = mimeLines.join('\r\n');
      const encoded = this.base64UrlEncodeUtf8(rawMessage);

      const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw: encoded }),
      });

      if (res.status === 401) {
        this.cachedAccessToken = null;
        this.isConnected.set(false);
        this.needsAuth.set(true);
        throw new Error('Gmail session expired. Please sign in again.');
      }

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || `Failed to send email (${res.status})`);
      }

      this.statusMsg.set(`Email sent to ${toClean} via Gmail.`);
      this.isComposeOpen.set(false);
      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to send email.';
      this.errorMsg.set(msg);
      return { success: false, error: msg };
    } finally {
      this.isSending.set(false);
    }
  }

  async trashMessageConfirmed(messageId: string): Promise<{ success: boolean; error?: string }> {
    const token = this.getTokenOrPrompt();
    if (!token) {
      return { success: false, error: 'Please sign in with Google first.' };
    }

    try {
      const res = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${messageId}/trash`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody?.error?.message || `Failed to move email to Trash (${res.status})`);
      }

      this.messages.update((prev) => prev.filter((m) => m.id !== messageId));
      if (this.selectedMessage()?.id === messageId) {
        const remaining = this.messages();
        this.selectedMessage.set(remaining[0] || null);
      }
      this.statusMsg.set('Message moved to Gmail Trash.');
      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete message.';
      this.errorMsg.set(msg);
      return { success: false, error: msg };
    }
  }

  private mapGmailMessage(raw: GmailApiMessage): GmailMessageSummary {
    const headers = raw.payload?.headers || [];
    const getHeader = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

    const bodyText = this.extractPlainBody(raw.payload) || raw.snippet || '';
    const labels = raw.labelIds || [];

    return {
      id: raw.id,
      threadId: raw.threadId,
      subject: getHeader('Subject') || '(No Subject)',
      from: getHeader('From') || 'Unknown Sender',
      to: getHeader('To') || '',
      date: getHeader('Date') || '',
      snippet: this.decodeHtmlEntities(raw.snippet || ''),
      bodyText: bodyText.trim(),
      isUnread: labels.includes('UNREAD'),
      labelIds: labels,
    };
  }

  private extractPlainBody(payload?: GmailApiMessage['payload']): string {
    if (!payload) return '';
    if (payload.body?.data && (!payload.mimeType || payload.mimeType === 'text/plain')) {
      return this.base64UrlDecodeUtf8(payload.body.data);
    }
    if (payload.parts && payload.parts.length > 0) {
      const plainPart = this.findPartByMime(payload.parts, 'text/plain');
      if (plainPart?.body?.data) {
        return this.base64UrlDecodeUtf8(plainPart.body.data);
      }
      const htmlPart = this.findPartByMime(payload.parts, 'text/html');
      if (htmlPart?.body?.data) {
        const html = this.base64UrlDecodeUtf8(htmlPart.body.data);
        return html
          .replace(/<style[\s\S]*?<\/style>/gi, '')
          .replace(/<script[\s\S]*?<\/script>/gi, '')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      }
    }
    if (payload.body?.data) {
      return this.base64UrlDecodeUtf8(payload.body.data);
    }
    return '';
  }

  private findPartByMime(parts: GmailApiPart[], mimeType: string): GmailApiPart | null {
    for (const part of parts) {
      if (part.mimeType === mimeType && part.body?.data) {
        return part;
      }
      if (part.parts) {
        const nested = this.findPartByMime(part.parts, mimeType);
        if (nested) return nested;
      }
    }
    return null;
  }

  private base64UrlEncodeUtf8(input: string): string {
    const bytes = new TextEncoder().encode(input);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  private base64UrlDecodeUtf8(data: string): string {
    try {
      const base64 = data.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
      const binary = atob(padded);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      return new TextDecoder().decode(bytes);
    } catch {
      return '';
    }
  }

  private encodeMimeHeader(value: string): string {
    if (/^[\x20-\x7E]*$/.test(value)) return value;
    const encoded = btoa(
      Array.from(new TextEncoder().encode(value), (b) => String.fromCharCode(b)).join('')
    );
    return `=?UTF-8?B?${encoded}?=`;
  }

  private decodeHtmlEntities(str: string): string {
    return str
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  }
}
