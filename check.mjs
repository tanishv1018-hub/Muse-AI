import {createFalClient} from '@fal-ai/client'
if(!process.env.FAL_KEY)throw Error('Set FAL_KEY in .env.local first.')
try{
 await createFalClient().agent.models.listAgentModels()
 console.log('Agent model list accessible. No generation attempted.')
}catch(e){
 console.error(e.status===403?'403: check AGENT permission with fal support.':'Access check failed. Check your key and network.', e.status||'')
 process.exitCode=1
}
