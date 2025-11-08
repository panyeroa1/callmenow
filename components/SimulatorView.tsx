import React, { Suspense } from 'react';
import { LoadingIndicator } from './LoadingIndicator';

const Dialer = React.lazy(() => import('./Dialer'));

interface SimulatorViewProps {
    onToggleWebDemo: () => void;
}

const SimulatorView: React.FC<SimulatorViewProps> = ({ onToggleWebDemo }) => {
    return (
        <Suspense fallback={<LoadingIndicator />}>
            <Dialer onToggleWebDemo={onToggleWebDemo} />
        </Suspense>
    );
};

export default SimulatorView;
