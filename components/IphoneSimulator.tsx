import React, { useState, useEffect } from 'react';

interface IphoneSimulatorProps {
  previewHtml?: string | null;
  children?: React.ReactNode;
}

export const IphoneSimulator: React.FC<IphoneSimulatorProps> = ({ previewHtml, children }) => {
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000 * 30); // Update every 30 seconds
    return () => clearInterval(timer);
  }, []);

  const formattedTime = currentTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <div className="w-[380px] h-[822px] bg-black rounded-[60px] shadow-2xl p-4 border-4 border-eburon-border/30 relative overflow-hidden">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-40 h-8 bg-black rounded-b-2xl z-20 flex justify-center items-center">
        <div className="w-16 h-2 bg-gray-800 rounded-full mr-4"></div>
        <div className="w-2 h-2 bg-gray-800 rounded-full"></div>
      </div>
      <div className="absolute top-5 left-8 text-white font-bold text-sm z-30">{formattedTime}</div>
       <div className="absolute top-5 right-8 text-white font-bold text-sm z-30 flex items-center gap-1.5">
          {/* Icons removed as requested */}
      </div>

      <div className="w-full h-full bg-eburon-bg rounded-[44px] overflow-hidden">
         {children ? (
            children
         ) : previewHtml ? (
            <iframe
                srcDoc={previewHtml}
                className="w-full h-full border-none"
                title="App Preview"
                sandbox="allow-scripts allow-same-origin"
            />
        ) : null}
      </div>
       <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-32 h-1 bg-gray-500 rounded-full"></div>
    </div>
  );
};