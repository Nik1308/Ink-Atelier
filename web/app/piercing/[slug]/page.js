import ServiceGuidePage, { guideMetadata, guideParams } from '../../../components/ServiceGuidePage';

export const revalidate = 3600;
export const dynamicParams = false;
export const generateStaticParams = () => guideParams('piercing');
export async function generateMetadata({ params }) {
  return guideMetadata('piercing', (await params).slug);
}
export default async function Page({ params }) {
  return <ServiceGuidePage category="piercing" slug={(await params).slug} />;
}
