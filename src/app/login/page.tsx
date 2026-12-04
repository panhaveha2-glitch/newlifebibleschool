import {AuthScreen} from '@/components/auth/auth-screen';
export default async function Login({searchParams}:{searchParams:Promise<{error?:string}>}){
  const {error}=await searchParams;return <AuthScreen mode="login" error={error==='resetExpired'?error:undefined}/>;
}
