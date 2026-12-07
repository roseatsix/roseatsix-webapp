import { useNavigate } from 'react-router';
import { dayKey } from '../../domain/dates';
import { YearView } from './YearView';

/** Phone year screen (design YearS). */
export function YearScreen() {
  const navigate = useNavigate();
  return <YearView onOpenDay={(d) => navigate(`/journal?day=${dayKey(d)}`)} />;
}
