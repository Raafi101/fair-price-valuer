import {quote,validSymbol} from '../../../lib/providers';
export async function GET(request:Request){try{return Response.json(await quote(validSymbol(new URL(request.url).searchParams.get('symbol')??'META')),{headers:{'Cache-Control':'no-store'}});}catch(e){return Response.json({error:e instanceof Error?e.message:'Quote unavailable'},{status:502});}}
