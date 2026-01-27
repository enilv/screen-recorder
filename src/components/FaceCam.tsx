import React, { useRef, useEffect, useState } from 'react';
import { Move, X } from 'lucide-react';

interface FaceCamProps {
    onClose: () => void;
    onError?: (message: string) => void;
}

const FaceCam: React.FC<FaceCamProps> = ({ onClose, onError }) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const [position, setPosition] = useState({ x: window.innerWidth - 340, y: window.innerHeight - 340 });
    const [isDragging, setIsDragging] = useState(false);
    const dragStartRef = useRef({ x: 0, y: 0 });

    useEffect(() => {
        // Start Webcam
        navigator.mediaDevices.getUserMedia({ video: true })
            .then(stream => {
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                }
            })
            .catch(err => {
                console.error("Failed to access webcam:", err);
                if (onError) onError("Camera access blocked. Check browser permissions (🔒 icon or Safari Settings).");
                onClose(); // Close if failed
            });

        return () => {
            // Cleanup tracks
            if (videoRef.current && videoRef.current.srcObject) {
                const stream = videoRef.current.srcObject as MediaStream;
                stream.getTracks().forEach(track => track.stop());
            }
        };
    }, [onClose]);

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
            className="fixed z-50 rounded-full overflow-hidden shadow-2xl border-4 border-white/20 group"
            style={{
                left: position.x,
                top: position.y,
                width: '300px',
                height: '300px',
                cursor: isDragging ? 'grabbing' : 'grab'
            }}
        >
            {/* Drag Handle Overlay */}
            <div
                onMouseDown={handleMouseDown}
                className="absolute inset-0 z-10 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity"
            >
                <Move className="text-white w-8 h-8" />
            </div>

            {/* Close Button */}
            <button
                onClick={onClose}
                className="absolute top-4 right-4 z-20 p-2 bg-red-500 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-600"
            >
                <X className="w-4 h-4 text-white" />
            </button>

            <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover transform scale-x-[-1]" // Mirror effect
            />
        </div>
    );
};

export default FaceCam;
