import { WorkingNotesPreview } from './Collapsible';
import './_group.css';
import './Collapsible.css';

export function Collapsed() {
  return <WorkingNotesPreview initiallyOpen={false} />;
}
