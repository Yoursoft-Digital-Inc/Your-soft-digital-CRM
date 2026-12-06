import React, { useEffect, useState } from 'react';
// import { Sidebar } from "@/components/Sidebar"; // Removed: global sidebar in App.tsx
import { Plus, Scissors, DollarSign, Clock, X } from "lucide-react";
import { getServices, createService, deleteService } from "@/features/services";
import type { CreateServicePayload, ServiceEntity } from "@/features/services";

type ServiceFormData = { name: string; basePrice: string; durationMinutes: string };

function buildServicePayload(form: ServiceFormData): CreateServicePayload {
  const name = form.name.trim();
  if (!name || name.length > 255) throw new Error("Enter a service name of 1 to 255 characters.");

  const basePrice = Number(form.basePrice);
  if (!form.basePrice.trim() || !Number.isFinite(basePrice) || basePrice < 0) {
    throw new Error("Enter a valid non-negative price.");
  }

  const durationMinutes = Number(form.durationMinutes);
  if (!form.durationMinutes.trim() || !Number.isInteger(durationMinutes) || durationMinutes < 0) {
    throw new Error("Enter a valid duration in whole minutes.");
  }

  return { name, basePrice, durationMinutes };
}

export default function Services() {
  const [services, setServices] = useState<ServiceEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form State
  const [formData, setFormData] = useState<ServiceFormData>({ name: "", basePrice: "", durationMinutes: "30" });

  useEffect(() => { loadServices(); }, []);

  const loadServices = async () => {
    try {
      const data = await getServices();
      setServices(data);
    } catch (error) {
      console.error("Failed to load services:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      await createService(buildServicePayload(formData));

      alert("Service Added!");
      setIsModalOpen(false);
      setFormData({ name: "", basePrice: "", durationMinutes: "30" });
      loadServices(); // Refresh list
    } catch (error) {
      alert(error instanceof Error ? error.message : "Error saving service");
    }
  };

  const handleDelete = async (id: ServiceEntity['id']) => {
    if (!confirm("Are you sure you want to delete this service?")) return;
    try {
      await deleteService(id);
      loadServices();
    } catch (error) {
      console.error("Failed to delete service:", error);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <main className="flex-1 ml-64 p-8">

        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-foreground">Services Menu</h1>
            <p className="text-ink-2">Manage what your company provides</p>
          </div>
          <button
            onClick={() => setIsModalOpen(true)}
            className="bg-black text-foreground px-4 py-2 rounded-md flex items-center hover:bg-gray-800 transition"
          >
            <Plus size={18} className="mr-2" /> Add Service
          </button>
        </div>

        {/* Services Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {services.map((service) => (
            <div key={service.id} className="bg-card p-6 rounded-md border border-[rgba(15,23,42,0.06)] shadow-sm hover:shadow-md transition">
              <div className="flex justify-between items-start mb-4">
                <div className="bg-primary/10 p-3 rounded-md">
                  <Scissors className="text-primary" size={24} />
                </div>
                <button onClick={() => handleDelete(service.id)} className="text-muted-foreground hover:text-red-500">
                  <X size={18} />
                </button>
              </div>

              <h3 className="text-lg font-bold text-foreground mb-1">{service.name}</h3>
              <div className="flex items-center gap-4 text-sm text-ink-2 mt-4">
                <span className="flex items-center"><DollarSign size={14} className="mr-1" /> {service.basePrice == null ? "Not set" : `$${service.basePrice.toFixed(2)}`}</span>
                <span className="flex items-center"><Clock size={14} className="mr-1" /> {service.durationMinutes} mins</span>
              </div>
            </div>
          ))}
        </div>

      </main>

      {/* Add Service Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 backdrop-blur-sm">
          <div className="bg-card p-8 rounded-md card-shadow w-96 animate-in zoom-in duration-200">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">Add Service</h2>
              <button onClick={() => setIsModalOpen(false)}><X size={20} className="text-muted-foreground hover:text-red-500" /></button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-200 mb-1">Service Name</label>
                <input
                  placeholder="e.g. Haircut, Dental Cleaning"
                  className="w-full p-2 border rounded-md"
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-200 mb-1">Price ($)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="w-full p-2 border rounded-md"
                    value={formData.basePrice}
                    onChange={e => setFormData({ ...formData, basePrice: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-200 mb-1">Duration (min)</label>
                  <select
                    className="w-full p-2 border rounded-md"
                    value={formData.durationMinutes}
                    onChange={e => setFormData({ ...formData, durationMinutes: e.target.value })}
                  >
                    <option value="15">15 min</option>
                    <option value="30">30 min</option>
                    <option value="45">45 min</option>
                    <option value="60">1 Hour</option>
                    <option value="90">1.5 Hours</option>
                  </select>
                </div>
              </div>

              <button
                onClick={handleSave}
                className="w-full bg-primary text-primary-foreground py-3 rounded-md font-semibold mt-4 hover:bg-primary/80"
              >
                Save Service
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
