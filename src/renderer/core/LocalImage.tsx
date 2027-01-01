import { useState, type ImgHTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'

type Props = ImgHTMLAttributes<HTMLImageElement> & { src: string }

function Picture({ src, ...props }: Props) {
  const { t } = useTranslation()
  const [missing, setMissing] = useState(false)
  if (missing) return <span className="elsewhere">{t('sync.pictureElsewhere')}</span>
  return <img {...props} src={src} onError={() => setMissing(true)} />
}

/** Pictures stay on the device that added them; elsewhere they are announced instead. */
export const LocalImage = (props: Props) => <Picture key={props.src} {...props} />
