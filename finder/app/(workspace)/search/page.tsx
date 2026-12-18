import { Suspense } from "react";
import { PageHead } from "@/components/page-head";
import { SearchView } from "@/components/search-view";

export default function SearchPage() { return <><PageHead title="Search" sub="Search the text and details Finder reads from your documents." /><Suspense fallback={null}><SearchView /></Suspense></>; }
