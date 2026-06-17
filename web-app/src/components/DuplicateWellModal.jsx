import React, { useState } from 'react';
import { AlertTriangle, MapPin, Calendar, User, X } from 'lucide-react';
import { resolveMediaUrl } from '../utils/mediaUrl';

/**
 * DuplicateWellModal Component
 * Shows potential duplicate wells within radius
 * User must confirm to proceed with submission
 */
const DuplicateWellModal = ({ duplicates, onConfirm, onCancel, newWellData }) => {
  const [selectedDuplicate, setSelectedDuplicate] = useState(null);
  const [acknowledgeChecked, setAcknowledgeChecked] = useState(false);

  const calculateDistance = (meters) => {
    if (meters < 1000) {
      return `${Math.round(meters)}m`;
    }
    return `${(meters / 1000).toFixed(2)}km`;
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  };

  const handleConfirm = () => {
    if (!acknowledgeChecked) {
      alert('Please confirm that this is not a duplicate well');
      return;
    }
    onConfirm();
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="bg-amber-500 text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6" />
            <h2 className="text-xl font-bold">Potential Duplicate Wells Found</h2>
          </div>
          <button
            onClick={onCancel}
            className="text-white hover:bg-amber-600 rounded p-1 transition"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto max-h-[calc(90vh-180px)]">
          <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <p className="text-amber-900 font-medium mb-2">
              ⚠️ We found {duplicates.length} well{duplicates.length > 1 ? 's' : ''} within 50 meters of your location
            </p>
            <p className="text-amber-800 text-sm">
              Please verify your well is different from those listed below. Submitting duplicate wells may result in rejection.
            </p>
          </div>

          {/* Your Well Info */}
          <div className="mb-6">
            <h3 className="font-semibold text-lg mb-3 text-gray-700">Your Well Details</h3>
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 grid grid-cols-2 gap-3">
              <div>
                <span className="text-sm text-gray-600">Well Type:</span>
                <p className="font-medium">{newWellData.wellType}</p>
              </div>
              <div>
                <span className="text-sm text-gray-600">Depth:</span>
                <p className="font-medium">{newWellData.depth}m</p>
              </div>
              <div>
                <span className="text-sm text-gray-600">Water Level:</span>
                <p className="font-medium">{newWellData.waterLevel}m</p>
              </div>
              <div>
                <span className="text-sm text-gray-600">Status:</span>
                <p className="font-medium">{newWellData.operationalStatus}</p>
              </div>
              <div className="col-span-2">
                <span className="text-sm text-gray-600">Location:</span>
                <p className="font-medium text-sm">
                  {newWellData.state}, {newWellData.district}, PIN: {newWellData.pincode}
                </p>
              </div>
            </div>
          </div>

          {/* Existing Wells */}
          <div>
            <h3 className="font-semibold text-lg mb-3 text-gray-700">
              Existing Wells Nearby ({duplicates.length})
            </h3>
            <div className="space-y-3">
              {duplicates.map((well, index) => (
                <div
                  key={well._id}
                  className={`border rounded-lg p-4 transition cursor-pointer ${
                    selectedDuplicate === well._id
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-300 hover:border-gray-400'
                  }`}
                  onClick={() => setSelectedDuplicate(well._id)}
                >
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <span className="inline-block px-2 py-1 bg-gray-200 text-gray-700 text-xs font-semibold rounded">
                        Well #{index + 1}
                      </span>
                      <span className={`ml-2 inline-block px-2 py-1 text-xs font-semibold rounded ${
                        well.status === 'approved' ? 'bg-green-100 text-green-700' :
                        well.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                        'bg-red-100 text-red-700'
                      }`}>
                        {well.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-red-600 font-semibold">
                      <MapPin className="w-4 h-4" />
                      {calculateDistance(well.distance)}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <span className="text-gray-600">Well Type:</span>
                      <p className="font-medium">{well.wellType}</p>
                    </div>
                    <div>
                      <span className="text-gray-600">Depth:</span>
                      <p className="font-medium">{well.depth}m</p>
                    </div>
                    <div>
                      <span className="text-gray-600">Water Level:</span>
                      <p className="font-medium">{well.waterLevel}m</p>
                    </div>
                    <div>
                      <span className="text-gray-600">Status:</span>
                      <p className="font-medium">{well.operationalStatus}</p>
                    </div>
                    <div className="col-span-2 flex items-center gap-2 text-gray-600">
                      <Calendar className="w-4 h-4" />
                      <span>Submitted: {formatDate(well.createdAt)}</span>
                    </div>
                    <div className="col-span-2 flex items-center gap-2 text-gray-600">
                      <User className="w-4 h-4" />
                      <span>By: {well.studentId?.name || 'Unknown'}</span>
                    </div>
                  </div>

                  {/* Show images if available */}
                  {well.images && well.images.length > 0 && (
                    <div className="mt-3">
                      <span className="text-xs text-gray-600">Well Images:</span>
                      <div className="flex gap-2 mt-1">
                        {well.images.slice(0, 3).map((img, idx) => (
                          <img
                            key={idx}
                            src={resolveMediaUrl(img)}
                            alt={`Well ${index + 1} - Image ${idx + 1}`}
                            className="w-20 h-20 object-cover rounded border"
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Confirmation Checkbox */}
          <div className="mt-6 p-4 bg-gray-50 border border-gray-300 rounded-lg">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={acknowledgeChecked}
                onChange={(e) => setAcknowledgeChecked(e.target.checked)}
                className="mt-1 w-5 h-5 text-blue-600 rounded focus:ring-2 focus:ring-blue-500"
              />
              <div className="text-sm">
                <p className="font-semibold text-gray-900 mb-1">
                  I confirm that my well is NOT a duplicate
                </p>
                <p className="text-gray-600">
                  I have reviewed the existing wells listed above and confirm that the well I am submitting is genuinely different and not previously documented. I understand that submitting duplicate wells may lead to rejection and potential consequences.
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-gray-100 px-6 py-4 flex justify-end gap-3">
          <button
            onClick={onCancel}
            className="px-6 py-2 border border-gray-300 rounded-lg text-gray-700 font-medium hover:bg-gray-200 transition"
          >
            Cancel Submission
          </button>
          <button
            onClick={handleConfirm}
            disabled={!acknowledgeChecked}
            className={`px-6 py-2 rounded-lg font-medium transition ${
              acknowledgeChecked
                ? 'bg-blue-600 text-white hover:bg-blue-700'
                : 'bg-gray-300 text-gray-500 cursor-not-allowed'
            }`}
          >
            Confirm & Submit Anyway
          </button>
        </div>
      </div>
    </div>
  );
};

export default DuplicateWellModal;
