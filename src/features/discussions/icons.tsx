const Icon = ({ d, fill }: { d: string; fill?: boolean }) => (
  <svg aria-hidden viewBox="0 0 24 24" className="size-4 shrink-0" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
);
export const UpIcon = ({ on }: { on?: boolean }) => <Icon fill={on} d="M12 4 4 13h5v7h6v-7h5z" />;
export const DownIcon = ({ on }: { on?: boolean }) => <Icon fill={on} d="M12 20l8-9h-5V4H9v7H4z" />;
export const EyeIcon = () => <Icon d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />;
export const CommentIcon = () => <Icon d="M4 5h16v11H11l-5 4v-4H4z" />;
export const PinIcon = () => <Icon fill d="M9 3h6l-1 6 4 4H6l4-4zM12 13v8" />;
