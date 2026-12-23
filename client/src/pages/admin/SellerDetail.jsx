import React from 'react';
import { useParams, Link } from 'react-router-dom';
import AdminSidebar from '../../components/admin/AdminSidebar';
import SellerDetailView from '../../components/admin/SellerDetailView';
import { ArrowLeft } from 'lucide-react';

const SellerDetail = () => {
  const { id } = useParams();

  return (
    <div className="flex-1 flex flex-col md:flex-row">
      <AdminSidebar />

      <main className="admin-main">
        {/* Navigation Breadcrumb */}
        <div>
          <Link
            to="/admin/sellers"
            className="inline-flex items-center gap-2 text-xs font-bold text-bakery-600 hover:text-chocolate transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-amber-600" />
            <span>Back to Sellers</span>
          </Link>
        </div>

        {/* Full Details & Inventory View */}
        <SellerDetailView sellerId={id} isModal={false} />
      </main>
    </div>
  );
};

export default SellerDetail;
