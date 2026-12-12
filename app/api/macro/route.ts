import {macro} from '../../../lib/providers';
export async function GET(){try{return Response.json(await macro(),{headers:{'Cache-Control':'no-store'}});}catch{return Response.json({error:'Economic indicators are unavailable.',items:[]},{status:502});}}
