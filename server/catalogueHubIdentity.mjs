import {authorizeCatalogueViewer} from './catalogueHubAccess.mjs';

// Server SDK verifies the JWT against its configured Firebase project.
// Revocation/disabled-user checks are mandatory, not a client claim.
export async function readCatalogueIdentity(auth,authorization){
 if(!auth||typeof auth.verifyIdToken!=='function'||typeof authorization!=='string'||!/^Bearer [A-Za-z0-9_.-]{1,8192}$/.test(authorization))return null;
 try{
  const user=await auth.verifyIdToken(authorization.slice(7),true);
  return user?.email_verified===true&&typeof user.uid==='string'&&user.uid.length>0?{uid:user.uid,email:user.email}:null;
 }catch{return null}
}
export function createCatalogueOwnerAuthenticator({auth,ownerUids,isAdmin}){
 if(!auth||typeof ownerUids!=='function'||typeof isAdmin!=='function')throw Error('configuration');
 return async authorization=>{
  const access={readIdentity:()=>readCatalogueIdentity(auth,authorization),ownerUids,isAdmin};
  const result=await authorizeCatalogueViewer(access);
  return result.viewer?{id:result.viewer.uid}:null;
 };
}
