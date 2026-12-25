import { SvgMaskIcon } from '../media/SvgMaskIcon';


type PageLoaderProps = {
  visible: boolean;
};

export function PageLoader({ visible }: PageLoaderProps) {
  return (
    <div
      className={`page-loader${visible ? '' : ' is-hidden'}`}
      role="status"
      aria-label="Loading"
      aria-hidden={!visible}
    >
      <SvgMaskIcon className="page-loader__logo" src="/css/images/maze-logo.svg" />
    </div>
  );
}
