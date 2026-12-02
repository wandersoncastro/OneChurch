import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, processLock } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const configured = Boolean(url && key && !url.includes('SEU-PROJETO') && !key.includes('SUA_CHAVE'));
export const supabase = configured ? createClient(url!, key!, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web', lock: processLock },
}) : null;
if (Platform.OS !== 'web' && supabase) {
  AppState.addEventListener('change', state => { if (state === 'active') supabase.auth.startAutoRefresh(); else supabase.auth.stopAutoRefresh(); });
}
export function client() { if (!supabase) throw new Error('A igreja ainda não foi conectada ao Supabase.'); return supabase; }
export async function mediaUrl(path: string) {
  if (!path) return '';
  const { data, error } = await client().storage.from('church-media').createSignedUrl(path, 900);
  if (error) throw error;
  return data.signedUrl;
}
