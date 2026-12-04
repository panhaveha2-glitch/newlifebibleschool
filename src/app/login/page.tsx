import {AuthScreen} from '@/components/auth/auth-screen';
import {safeNextPath} from '@/lib/validation/security';
export default async function Login({searchParams}:{searchParams:Promise<{error?:string;next?:string}>}){
  const {error,next}=await searchParams;
  return <AuthScreen mode="login" error={error==='resetExpired'?error:undefined} next={safeNextPath(next)??undefined}/>;
}
