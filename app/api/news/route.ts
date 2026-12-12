import {news,validSymbol} from '../../../lib/providers';
export async function GET(request:Request){try{return Response.json(await news(validSymbol(new URL(request.url).searchParams.get('symbol')??'META')),{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Headlines are unavailable. Try again later.',items:[]},{status:502});}}
