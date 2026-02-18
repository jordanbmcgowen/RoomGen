import React, { useRef } from 'react';

interface UploadZoneProps {
  onFileSelect: (files: File[]) => void;
  label: string;
  subLabel?: string;
  icon?: React.ReactNode;
  compact?: boolean;
  multiple?: boolean;
}

export const UploadZone: React.FC<UploadZoneProps> = ({ 
  onFileSelect, 
  label, 
  subLabel, 
  icon,
  compact = false,
  multiple = true
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (fileList && fileList.length > 0) {
      onFileSelect(Array.from(fileList));
    }
    // Reset value so same file can be selected again if needed
    if (fileInputRef.current) {
        fileInputRef.current.value = '';
    }
  };

  return (
    <div 
      onClick={handleClick}
      className={`
        border border-dashed border-stone-300 rounded-xl 
        ${compact ? 'p-4' : 'p-10'}
        flex flex-col items-center justify-center text-center cursor-pointer 
        hover:border-gold hover:bg-gold/5 transition-all duration-300 group
      `}
    >
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={handleChange} 
        accept="image/*" 
        className="hidden" 
        multiple={multiple}
      />
      <div className="text-stone-400 group-hover:text-gold transition-colors mb-3 transform group-hover:scale-110 duration-300">
        {icon || (
          <svg className="w-10 h-10 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
        )}
      </div>
      <h3 className="font-bold text-navy text-lg">{label}</h3>
      {subLabel && <p className="text-sm text-stone-500 mt-1">{subLabel}</p>}
    </div>
  );
};