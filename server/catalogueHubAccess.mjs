// Private catalogue overview authorization; invoke again after upstream I/O.
export async function authorizeCatalogueViewer({readIdentity,ownerUids,isAdmin},expectedUid){
 const viewer=await readIdentity();
 if(!viewer||typeof viewer.uid!=='string'||!viewer.uid)return {status:401,viewer:null};
 if(expectedUid!==undefined&&viewer.uid!==expectedUid)return {status:403,viewer:null};
 if(!ownerUids().includes(viewer.uid)||!await isAdmin(viewer)||!ownerUids().includes(viewer.uid))return {status:403,viewer:null};
 return {status:200,viewer};
}
