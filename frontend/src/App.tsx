import { Route, Routes } from 'react-router-dom'
import { AdminLayout, CustomerOnly, DeveloperLayout, PublicLayout, RequireAuth, RequireSeller, SellerLayout } from './components/Layout'
import Home from './pages/customer/Home'
import Discover from './pages/customer/Discover'
import ProductDetail from './pages/customer/ProductDetail'
import SellerProfile from './pages/customer/SellerProfile'
import CatalogueDetail from './pages/customer/CatalogueDetail'
import Basket from './pages/customer/Basket'
import EnquirySuccess from './pages/customer/EnquirySuccess'
import Auth from './pages/customer/Auth'
import Sell from './pages/customer/Sell'
import Apps from './pages/customer/Apps'
import PublicSite from './pages/customer/PublicSite'
import SiteCheckout from './pages/customer/SiteCheckout'
import SiteLogin from './pages/customer/SiteLogin'
import SiteAdmin from './pages/customer/SiteAdmin'
import SiteAccount from './pages/customer/SiteAccount'
import SiteOrderTracking from './pages/customer/SiteOrderTracking'
import { ProductTrustPage, SellerTrustPage, TrustPage } from './pages/customer/Trust'
import AccountProfile from './pages/customer/AccountProfile'
import MyEnquiries from './pages/customer/MyEnquiries'
import MyOrders from './pages/customer/MyOrders'
import ExternalOrderTracking from './pages/customer/ExternalOrderTracking'
import Requirements from './pages/customer/Requirements'
import RequirementDetail from './pages/customer/RequirementDetail'
import CustomerEnquiryDetail from './pages/customer/CustomerEnquiryDetail'
import Saved from './pages/customer/Saved'
import NotFound from './pages/customer/NotFound'
import SellerOnboarding from './pages/seller/Onboarding'
import SellerDashboard from './pages/seller/Dashboard'
import SellerProducts from './pages/seller/Products'
import SellerCatalogues from './pages/seller/Catalogues'
import SellerProductEditor from './pages/seller/ProductEditor'
import SellerEnquiries from './pages/seller/Enquiries'
import SellerEnquiryDetail from './pages/seller/EnquiryDetail'
import SellerRequirements from './pages/seller/Requirements'
import SellerRequirementDetail from './pages/seller/RequirementDetail'
import SellerProfilePage from './pages/seller/Profile'
import SellerVerification from './pages/seller/Verification'
import SellerIntegrations from './pages/seller/Integrations'
import SellerWebsitePage from './pages/seller/Website'
import SellerOrders from './pages/seller/Orders'
import SellerInventory from './pages/seller/Inventory'
import SellerWebsitePreview from './pages/seller/WebsitePreview'
import SellerApps from './pages/seller/Apps'
import SellerAnalytics from './pages/seller/Analytics'
import AdminDashboard from './pages/admin/Dashboard'
import AdminSellers from './pages/admin/Sellers'
import AdminVerifications from './pages/admin/Verifications'
import AdminReports from './pages/admin/Reports'
import AdminModeration from './pages/admin/Moderation'
import AdminApps from './pages/admin/Apps'
import AdminAudit from './pages/admin/Audit'
import AdminCategories from './pages/admin/Categories'
import AdminEnquiries from './pages/admin/Enquiries'
import AdminIntegrations from './pages/admin/Integrations'
import DeveloperApps from './pages/developer/Apps'

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<CustomerOnly><Home /></CustomerOnly>} />
        <Route path="discover" element={<CustomerOnly><Discover /></CustomerOnly>} />
        <Route path="products/:id" element={<CustomerOnly><ProductDetail /></CustomerOnly>} />
        <Route path="sellers/:slug" element={<CustomerOnly><SellerProfile /></CustomerOnly>} />
        <Route path="catalogues/:id" element={<CustomerOnly><CatalogueDetail /></CustomerOnly>} />
        <Route path="apps" element={<Apps />} />
        <Route path="basket" element={<CustomerOnly><Basket /></CustomerOnly>} />
        <Route path="enquiry/success" element={<CustomerOnly><EnquirySuccess /></CustomerOnly>} />
        <Route path="sell" element={<CustomerOnly><Sell /></CustomerOnly>} />
        <Route path="auth" element={<Auth />} />
        <Route path="account/profile" element={<RequireAuth roles={['customer']}><AccountProfile /></RequireAuth>} />
        <Route path="account/orders" element={<RequireAuth roles={['customer']}><MyOrders /></RequireAuth>} />
        <Route path="account/enquiries" element={<RequireAuth roles={['customer', 'admin']}><MyEnquiries /></RequireAuth>} />
        <Route path="account/enquiries/:id" element={<RequireAuth roles={['customer', 'admin']}><CustomerEnquiryDetail /></RequireAuth>} />
        <Route path="account/requirements" element={<RequireAuth roles={['customer']}><Requirements /></RequireAuth>} />
        <Route path="account/requirements/:id" element={<RequireAuth roles={['customer']}><RequirementDetail /></RequireAuth>} />
        <Route path="account/saved" element={<RequireAuth roles={['customer']}><Saved /></RequireAuth>} />
        <Route path="external-orders" element={<ExternalOrderTracking />} />
        <Route path="external-orders/:code" element={<ExternalOrderTracking />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="site/:slug" element={<PublicSite />} />
      <Route path="site/:slug/login" element={<SiteLogin />} />
      <Route path="site/:slug/account" element={<SiteAccount />} />
      <Route path="site/:slug/admin" element={<SiteAdmin />} />
      <Route path="site/:slug/checkout" element={<SiteCheckout />} />
      <Route path="site/:slug/order/:token" element={<SiteOrderTracking />} />
      <Route path="trust/product/:publicId" element={<ProductTrustPage />} />
      <Route path="trust/seller/:slug" element={<SellerTrustPage />} />
      <Route path="trust/:publicId" element={<TrustPage />} />

      <Route path="seller/onboarding" element={<RequireAuth><SellerOnboarding /></RequireAuth>} />
      <Route path="seller" element={<RequireAuth><SellerLayout /></RequireAuth>}>
        <Route element={<RequireSeller />}>
          <Route index element={<SellerDashboard />} />
          <Route path="products" element={<SellerProducts />} />
          <Route path="products/new" element={<SellerProductEditor />} />
          <Route path="products/:id" element={<SellerProductEditor />} />
          <Route path="catalogues" element={<SellerCatalogues />} />
          <Route path="enquiries" element={<SellerEnquiries />} />
          <Route path="enquiries/:id" element={<SellerEnquiryDetail />} />
          <Route path="requirements" element={<SellerRequirements />} />
          <Route path="requirements/:id" element={<SellerRequirementDetail />} />
          <Route path="profile" element={<SellerProfilePage />} />
          <Route path="verification" element={<SellerVerification />} />
          <Route path="orders" element={<SellerOrders />} />
          <Route path="inventory" element={<SellerInventory />} />
          <Route path="website" element={<SellerWebsitePage />} />
          <Route path="website/preview" element={<SellerWebsitePreview />} />
          <Route path="integrations" element={<SellerIntegrations />} />
          <Route path="apps" element={<SellerApps />} />
          <Route path="analytics" element={<SellerAnalytics />} />
        </Route>
      </Route>

      <Route path="admin" element={<RequireAuth roles={['admin']}><AdminLayout /></RequireAuth>}>
        <Route index element={<AdminDashboard />} />
        <Route path="sellers" element={<AdminSellers />} />
        <Route path="verifications" element={<AdminVerifications />} />
        <Route path="reports" element={<AdminReports />} />
        <Route path="moderation" element={<AdminModeration />} />
        <Route path="apps" element={<AdminApps />} />
        <Route path="categories" element={<AdminCategories />} />
        <Route path="enquiries" element={<AdminEnquiries />} />
        <Route path="integrations" element={<AdminIntegrations />} />
        <Route path="audit" element={<AdminAudit />} />
      </Route>

      <Route path="developer" element={<RequireAuth><DeveloperLayout /></RequireAuth>}>
        <Route index element={<DeveloperApps />} />
        <Route path="apps" element={<DeveloperApps />} />
      </Route>
    </Routes>
  )
}
