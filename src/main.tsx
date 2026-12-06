import { createRoot } from 'react-dom/client';
import './styles.css';
import { useRoute } from './router';
import { Home } from './pages/Home';
import { VenuePage } from './pages/VenuePage';
import { LevelEditor } from './pages/LevelEditor';
import { EventPage } from './pages/EventPage';
import { DEMO } from './api';

function App() {
  const [section, venueId, sub, id] = useRoute();
  if (section === 'venue' && venueId && sub === 'event' && id) return <EventPage key={venueId + id} venueId={venueId} eventId={id} />;
  if (section === 'venue' && venueId && sub === 'level' && id) return <LevelEditor key={venueId + id} venueId={venueId} levelId={id} />;
  if (section === 'venue' && venueId) return <VenuePage key={venueId} venueId={venueId} />;
  return <Home />;
}

createRoot(document.getElementById('root')!).render(<>
  <App />
  {DEMO && <div className="demo-badge" role="status">Demo: changes reset when you reload</div>}
</>);
