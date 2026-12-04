import Link from 'next/link';
import {getTranslations} from 'next-intl/server';
import {SiteHeader} from '@/components/layout/site';
import {Button} from '@/components/ui/button';
export default async function NotFound(){const t=await getTranslations();return <><SiteHeader/><main id="main" className="container page-space"><h1>{t('missing')}</h1><Button asChild><Link href="/library">{t('backLibrary')}</Link></Button></main></>;}
