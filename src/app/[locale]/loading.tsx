export default function Loading() {
    return (
        <div className="flex h-[calc(100vh-80px)] w-full items-center justify-center">
            <div className="relative h-16 w-16">
                <div className="absolute inset-0 rounded-full border-4 border-slate-700"></div>
                <div className="absolute inset-0 animate-spin rounded-full border-4 border-t-indigo-500 border-r-transparent border-b-transparent border-l-transparent"></div>
            </div>
        </div>
    );
}
