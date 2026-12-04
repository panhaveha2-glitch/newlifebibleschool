'use client';
import {useTranslations} from 'next-intl';
import {Button} from '@/components/ui/button';
export default function ErrorPage({reset}:{reset:()=>void}){const t=useTranslations();return <main id="main" className="container page-space"><h1>{t('failed')}</h1><Button onClick={reset}>{t('retry')}</Button></main>;}
