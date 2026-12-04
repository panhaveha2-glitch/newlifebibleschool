'use client';

import type {ReactNode} from 'react';
import {motion,useReducedMotion} from 'framer-motion';

export function HeroBookRow({children}:{children:ReactNode}){
  const reduced=useReducedMotion();
  return <motion.div className="hero-books" initial={reduced?false:{y:8}} animate={{y:0}} transition={{duration:0.4}}>
    {children}
  </motion.div>;
}
