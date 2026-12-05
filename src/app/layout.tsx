import type {Metadata,Viewport} from 'next';
import {NextIntlClientProvider} from 'next-intl';
import {getLocale,getTranslations} from 'next-intl/server';
import {cookies} from 'next/headers';
import '@fontsource-variable/inter';
import '@fontsource-variable/playfair-display';
import '@fontsource-variable/noto-sans-khmer';
import '@fontsource-variable/noto-serif-khmer';
import './globals.css';
import './workspace.css';
import {currentProfile} from '@/lib/auth/session';
import {ServiceWorker} from '@/components/layout/controls';
import {TelegramProvider} from '@/components/telegram/telegram-provider';

export const metadata:Metadata={title:{default:'New Life Bible School · Digital Library',template:'%s · NLBS Library'},
  description:'Bible School textbooks, course materials, and Christian educational resources.',
  applicationName:'NLBS Library',manifest:'/manifest.webmanifest',icons:{icon:'/icons/icon-192.png',apple:'/icons/apple.png'},
  appleWebApp:{capable:true,statusBarStyle:'default'}};
export const viewport:Viewport={themeColor:'#010f36',width:'device-width',initialScale:1,viewportFit:'cover'};
export default async function RootLayout({children}:{children:React.ReactNode}){
  const [locale,t,jar,profile]=await Promise.all([getLocale(),getTranslations(),cookies(),currentProfile()]);
  const theme=jar.get('nlbs_theme')?.value;
  return <html lang={locale} data-theme={theme==='light'||theme==='dark'?theme:undefined}><body>
    <NextIntlClientProvider><TelegramProvider initialAuthenticated={Boolean(profile)}><a className="skip-link" href="#main">{t('skip')}</a>{children}<ServiceWorker/></TelegramProvider></NextIntlClientProvider>
  </body></html>;
}
