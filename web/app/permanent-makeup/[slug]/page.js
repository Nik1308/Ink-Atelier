import ServiceGuidePage, { guideMetadata, guideParams } from '../../../components/ServiceGuidePage';

export const revalidate = 3600;
export const dynamicParams = false;
export const generateStaticParams = () => guideParams('pmu');
export async function generateMetadata({ params }) {
  return guideMetadata('pmu', (await params).slug);
}
export default async function Page({ params }) {
  return <ServiceGuidePage category="pmu" slug={(await params).slug} />;
}
