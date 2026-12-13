import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faHeart as faHeartSolid } from '@fortawesome/free-solid-svg-icons';
import { Link } from '../general/Link';
import { DONATE_URL } from '../../utils/constants';
import { StarBorder } from '../StarBorder/StarBorder';

export const DonateButton = () => {
  return (
    <StarBorder speed="10s">
      <Link
        href={DONATE_URL}
        className="group/donate flex w-full cursor-pointer justify-start gap-x-2 rounded-md bg-tm-red ring-white hover:bg-white focus:ring-1 focus:outline-hidden md:justify-start"
      >
        <div className="relative flex flex-row items-center gap-2 pl-1 text-sm text-stone-100">
          <div className="flex h-8 w-8 items-center justify-center rounded-full">
            <FontAwesomeIcon
              icon={faHeartSolid}
              size="lg"
              className="transition-transform duration-200 group-hover/donate:scale-125 group-hover/donate:text-tm-red"
            />
          </div>
          <p className="group-hover/donate:text-tm-red">Donate to TransitMatters</p>
        </div>
      </Link>
    </StarBorder>
  );
};
