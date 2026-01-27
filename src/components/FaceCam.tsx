import React, { useRef, useEffect, useState } from 'react';
import { Move, X } from 'lucide-react';

interface FaceCamProps {
    stream: MediaStream | null;
    onClose: () => void;
    onError?: (message: string) => void;
}

const FaceCam: React.FC<FaceCamProps> = ({ stream, onClose, onError }) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [position, setPosition] = useState({ x: 0, y: 0 }); // Init with safe logic
    const [isDragging, setIsDragging] = useState(false);
    const dragStartRef = useRef({ x: 0, y: 0 });

    useEffect(() => {
        // Safe access to window on mount
        setPosition({ x: window.innerWidth - 340, y: window.innerHeight - 340 });
    }, []);

    useEffect(() => {
        if (videoRef.current && stream) {
            videoRef.current.srcObject = stream;
        }
    }, [stream]);

    const handleMouseDown = (e: React.MouseEvent) => {
        setIsDragging(true);
        dragStartRef.current = { x: e.clientX - position.x, y: e.clientY - position.y };
    };

    useEffect(() => {
        const handleMouseMove = (e: MouseEvent) => {
            if (isDragging) {
                setPosition({
                    x: e.clientX - dragStartRef.current.x,
                    y: e.clientY - dragStartRef.current.y
                });
            }
        };

        const handleMouseUp = () => {
            setIsDragging(false);
        };

        if (isDragging) {
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
        }
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isDragging]);

    return (
        <div
            className="fixed z-50 group"
            style={{
                left: position.x,
                top: position.y,
                width: '300px',
                height: '300px',
                cursor: isDragging ? 'grabbing' : 'grab'
            }}
        >
            {/* The Circular Video Mask */}
            <div className="w-full h-full rounded-full overflow-hidden shadow-2xl border-4 border-white/20 relative bg-black">
                {/* Drag Handle Overlay (Inside Mask) */}
                <div
                    onMouseDown={handleMouseDown}
                    className="absolute inset-0 z-10 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity"
                >
                    <Move className="text-white w-8 h-8" />
                </div>

                <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover transform scale-x-[-1]"
                />
            </div>

            {/* Close Button (Outside Mask) */}
            <button
                onClick={onClose}
                className="absolute top-0 right-0 z-50 p-2.5 bg-red-500 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600 shadow-lg border-2 border-white transform translate-x-2 -translate-y-2"
                title="Turn Off Camera"
            >
                <X className="w-5 h-5 text-white" />
            </button>
        </div>
    );
};

export default FaceCam;
