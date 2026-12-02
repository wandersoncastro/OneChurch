import * as ImagePicker from 'expo-image-picker';
import * as Crypto from 'expo-crypto';
import { decode } from 'base64-arraybuffer';
import { client } from './supabase';

export async function pickMedia(prefix: string) {
  const result=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],base64:true,quality:0.85,allowsEditing:false});
  if(result.canceled)return null;
  const asset=result.assets[0];if(!asset?.base64)throw new Error('Não foi possível ler a imagem.');
  const mime=asset.mimeType||'image/jpeg';
  if(!['image/png','image/jpeg','image/webp'].includes(mime))throw new Error('Selecione PNG, JPEG ou WebP.');
  const bytes=decode(asset.base64);if(bytes.byteLength>2*1024*1024)throw new Error('A imagem deve ter até 2 MB.');
  const extension=mime==='image/png'?'png':mime==='image/webp'?'webp':'jpg';
  const path=`${prefix}/${Crypto.randomUUID()}.${extension}`;
  const {error}=await client().storage.from('church-media').upload(path,bytes,{contentType:mime,upsert:false});if(error)throw error;
  return path;
}
