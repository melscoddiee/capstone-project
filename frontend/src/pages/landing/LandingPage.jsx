import { useNavigate } from "react-router-dom";

export default function LandingPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-white p-10 font-[Poppins]">
      
      {/* MAIN CARD */}
      <div className="flex flex-row w-full max-w-[1000px] bg-white rounded-[40px] shadow-lg overflow-hidden min-h-[550px] border border-gray-200">
        
        {/* LEFT SIDE */}
        <div className="flex-1 flex flex-col items-center justify-center p-10 border-r border-gray-100">
          
          <h1 className="text-[28px] text-center font-bold text-brand-teal mb-8 leading-tight">
            Smart Logistics <br />
            <span className="text-gray-400 text-lg font-medium italic">
              Management System
            </span>
          </h1>
          
          <img
            src="/truck.png"
            alt="Logistics"
            className="w-full max-w-[500px] h-auto drop-shadow-lg"
          />
        </div>

        {/* RIGHT SIDE */}
        <div className="flex-1 flex flex-col justify-center p-16 bg-gray-100">
          
          <div className="w-full max-w-[320px] mx-auto">
            
            <h2 className="text-[32px] font-bold text-brand-teal mb-2">
              Hi, Welcome!
            </h2>
            
            <p className="text-gray-600 text-sm mb-10 leading-relaxed font-[Roboto]">
              Select role to start using Logistic <br />
              Management System.
            </p>

            <div className="flex flex-col gap-4">
              
              {/* LOGIN BUTTON */}
              <button
                onClick={() => navigate("/login")}
                className="w-full bg-brand-teal text-white py-3 rounded-full font-semibold shadow-md hover:bg-brand-dark transition"
              >
                Login
              </button>

              {/* DIVIDER */}
              <div className="flex items-center gap-3 py-1">
                <div className="flex-1 h-[1px] bg-gray-200"></div>
                <span className="text-brand-teal text-xs font-bold tracking-widest">
                  OR
                </span>
                <div className="flex-1 h-[1px] bg-gray-200"></div>
              </div>

              {/* REGISTER BUTTON */}
              <button
                onClick={() => navigate("/register")}
                className="w-full bg-brand-teal text-white py-3 rounded-full font-semibold shadow-md hover:bg-brand-dark transition"
              >
                Register
              </button>
            </div>

            <p className="mt-16 text-center text-xs text-brand-teal opacity-50 tracking-widest font-[Roboto]">
              © 2026 SMART LOGISTICS
            </p>

          </div>
        </div>
      </div>
    </div>
  );
}