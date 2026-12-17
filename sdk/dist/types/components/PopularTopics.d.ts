import React from "react";
interface Props {
    onTopicClick: (msg: string) => void;
    collapseSignal?: number;
}
export default function PopularTopics({ onTopicClick, collapseSignal }: Props): React.JSX.Element | null;
export {};
