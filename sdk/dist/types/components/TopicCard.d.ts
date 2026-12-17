import React from "react";
interface Props {
    title: string;
    icon?: string;
    onClick: () => void;
}
export default function TopicCard({ title, icon, onClick }: Props): React.JSX.Element;
export {};
