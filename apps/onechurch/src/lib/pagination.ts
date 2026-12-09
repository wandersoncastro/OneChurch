import {useEffect,useRef,useState} from 'react';
import {client} from './supabase';
export const PAGE_SIZE=25;
const EMPTY_ROWS:never[]=[];
export type PageResult<T>={rows:T[];total:number};
export async function fetchPage<T>(kind:string,filter:Record<string,unknown>={},page=0,size=PAGE_SIZE,signal?:AbortSignal):Promise<PageResult<T>>{
 let request=client().rpc('list_page',{p_kind:kind,p_filter:filter,p_offset:page*size,p_limit:size});if(signal)request=request.abortSignal(signal);const r=await request;if(r.error)throw r.error;return r.data;
}
export function useDebounced<T>(value:T,delay=300){const [current,setCurrent]=useState(value);useEffect(()=>{const t=setTimeout(()=>setCurrent(value),delay);return()=>clearTimeout(t);},[value,delay]);return current;}
export function usePage<T>(kind:string,filter:Record<string,unknown>={},enabled=true){
 const key=JSON.stringify(filter),[cursor,setCursor]=useState({key,page:0}),[revision,setRevision]=useState(0),[result,setResult]=useState<PageResult<T>&{key:string;page:number}>({rows:[],total:0,key:'',page:-1}),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const page=cursor.key===key?cursor.page:0,sequence=useRef(0);
 useEffect(()=>{const version=++sequence.current,controller=new AbortController();setResult({rows:[],total:0,key:'',page:-1});setError('');if(!enabled){setLoading(false);return;}setLoading(true);fetchPage<T>(kind,JSON.parse(key),page,PAGE_SIZE,controller.signal).then(r=>{if(sequence.current!==version)return;if(page>0&&page*PAGE_SIZE>=r.total){setCursor({key,page:Math.max(0,Math.ceil(r.total/PAGE_SIZE)-1)});return;}setResult({...r,key,page});}).catch(e=>{if(sequence.current===version&&!controller.signal.aborted){setError(String(e.message||e));setResult({rows:[],total:0,key,page});}}).finally(()=>{if(sequence.current===version)setLoading(false);});return()=>{sequence.current++;controller.abort();};},[kind,key,page,enabled,revision]);
 return {...result,rows:enabled&&result.key===key&&result.page===page?result.rows:EMPTY_ROWS,total:enabled&&result.key===key?result.total:0,loading:enabled&&(loading||result.key!==key||result.page!==page),error,page,setPage:(next:number)=>setCursor({key,page:Math.max(0,next)}),refresh:()=>setRevision(v=>v+1)};
}
