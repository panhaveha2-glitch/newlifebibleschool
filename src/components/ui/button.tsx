import {Slot} from '@radix-ui/react-slot';
import {cva,type VariantProps} from 'class-variance-authority';
import {clsx} from 'clsx';
import {twMerge} from 'tailwind-merge';
import type {ComponentProps} from 'react';

export const button = cva('button', {variants:{variant:{primary:'button-primary',outline:'button-outline',ghost:'button-ghost',gold:'button-gold',danger:'button-danger'},size:{default:'button-default',small:'button-small',icon:'button-icon'}},defaultVariants:{variant:'primary',size:'default'}});
export function Button({className,variant,size,asChild=false,...props}:ComponentProps<'button'> & VariantProps<typeof button> & {asChild?:boolean}) {
  const Component=asChild?Slot:'button';
  return <Component className={twMerge(clsx(button({variant,size}),className))} {...props}/>;
}
